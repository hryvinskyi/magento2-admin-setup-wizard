<?php
/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

declare(strict_types=1);

namespace Hryvinskyi\AdminSetupWizard\Test\Unit\Model\Session;

use Hryvinskyi\AdminSetupWizard\Api\Exception\UnknownWizardException;
use Hryvinskyi\AdminSetupWizard\Model\Item\DraftItems;
use Hryvinskyi\AdminSetupWizard\Model\Session\WizardSession;
use Hryvinskyi\AdminSetupWizard\Model\Session\WizardUrls;
use Hryvinskyi\AdminSetupWizard\Model\Wizard\WizardDefinitions;
use Hryvinskyi\AdminSetupWizard\Test\Unit\Fake\AuthorizationFake;
use Hryvinskyi\AdminSetupWizard\Test\Unit\Fake\DraftItemFake;
use Hryvinskyi\AdminSetupWizard\Test\Unit\Fake\RecordingLogger;
use Hryvinskyi\AdminSetupWizard\Test\Unit\Fake\ScopeIdFactoryFake;
use Hryvinskyi\AdminSetupWizard\Test\Unit\Fake\ScopeTreeFake;
use Hryvinskyi\AdminSetupWizard\Test\Unit\Fake\WizardDefinitionFactoryFake;
use Magento\Backend\Model\UrlInterface;
use Magento\Framework\Data\Form\FormKey;
use PHPUnit\Framework\TestCase;

/**
 * The session answer carries the session's form key, the wizard's own endpoints (the session's without a secret key),
 * the endpoints of each draft item the user may see, and where Advanced settings and Close lead at every scope the
 * wizard's reach offers; it is built for the wizard the id names, and an item that fails or is not for the user is left
 * out
 */
class WizardSessionTest extends TestCase
{
    private const ADMIN = 'https://admin.test/';
    private const DENIED_RULE = 'Magento_Backend::denied_items';

    /**
     * Every address is built by the admin's URL builder, for the wizard the id names
     *
     * @return void
     */
    public function testDescribesTheSessionsKeyAndTheWizardsAddresses(): void
    {
        $logger = new RecordingLogger();

        $session = $this->session($logger)->describe('test_wizard');

        $config = self::ADMIN . 'adminhtml/system_config/edit?section=test_section';
        $close = self::ADMIN . 'test/overview/index';
        self::assertSame([
            'formKey' => 'renewed-key',
            'endpoints' => [
                'save' => self::ADMIN . 'hryvinskyi_setup_wizard/wizard/save?id=test_wizard',
                'session' => self::ADMIN . 'hryvinskyi_setup_wizard/wizard/session?id=test_wizard&_nosecret=1',
                'items' => [
                    'test_item' => [
                        'save' => self::ADMIN . 'test/item/save',
                        'rows' => self::ADMIN . 'test/item/rows',
                    ],
                ],
            ],
            'links' => [
                'advanced' => [
                    'default' => $config,
                    'website:1' => $config . '&website=1',
                    'store:1' => $config . '&store=1',
                ],
                'close' => [
                    'default' => $close,
                    'website:1' => $close . '?website=1',
                    'store:1' => $close . '?store=1',
                ],
            ],
        ], $session);
        self::assertSame(
            ['broken_item', 'odd_item'],
            array_map(static fn (array $record): mixed => $record['context']['item'] ?? null, $logger->records)
        );
    }

    /**
     * A default-reach wizard links the default scope alone, and a wizard without items gives an empty object of them
     *
     * @return void
     */
    public function testDefaultReachWizardWithoutItems(): void
    {
        $session = $this->session(new RecordingLogger())->describe('other_wizard');

        self::assertSame(['default'], array_keys($session['links']['advanced']));
        self::assertSame(['default'], array_keys($session['links']['close']));
        self::assertSame('{}', json_encode($session['endpoints']['items'], JSON_THROW_ON_ERROR));
        self::assertStringEndsWith('?section=other_section', $session['links']['advanced']['default']);
        self::assertStringContainsString('id=other_wizard', $session['endpoints']['save']);
    }

    /**
     * A wizard nobody declared is unknown
     *
     * @return void
     */
    public function testUnknownWizardIsRefused(): void
    {
        $this->expectException(UnknownWizardException::class);

        $this->session(new RecordingLogger())->describe('missing_wizard');
    }

    /**
     * Build the session over two wizards, one website with one store view, and the items of the first wizard: one
     * with two endpoints, one under a rule the user lacks, one whose endpoints fail and one with a route that cannot
     * be used
     *
     * @param RecordingLogger $logger
     * @return WizardSession
     */
    private function session(RecordingLogger $logger): WizardSession
    {
        $urlBuilder = $this->createMock(UrlInterface::class);
        $urlBuilder->method('getUrl')->willReturnCallback(
            static function (?string $route = null, ?array $params = null): string {
                $query = $params === null || $params === [] ? '' : '?' . http_build_query($params);

                return self::ADMIN . $route . $query;
            }
        );
        $formKey = $this->createMock(FormKey::class);
        $formKey->method('getFormKey')->willReturn('renewed-key');
        $definition = [
            'title' => 'Set up the test feature',
            'acl_resource' => 'Magento_Backend::admin',
            'menu_id' => 'Magento_Backend::stores',
            'config_section' => 'test_section',
            'close_route' => 'test/overview/index',
        ];

        return new WizardSession(
            new WizardDefinitions(new WizardDefinitionFactoryFake(), [
                'test_wizard' => $definition,
                'other_wizard' => ['config_section' => 'other_section', 'reach' => 'default'] + $definition,
            ]),
            new ScopeTreeFake([
                ['id' => 'default', 'type' => 'default', 'name' => 'Default Config', 'code' => '', 'parent' => null],
                ['id' => 'website:1', 'type' => 'website', 'name' => 'Main', 'code' => 'base', 'parent' => 'default'],
                ['id' => 'store:1', 'type' => 'store', 'name' => 'One', 'code' => 'one', 'parent' => 'website:1'],
            ]),
            new DraftItems(new AuthorizationFake([self::DENIED_RULE]), ['test_wizard' => [
                'test_item' => new DraftItemFake(
                    'test_item',
                    'Magento_Backend::admin',
                    ['save' => 'test/item/save', 'rows' => 'test/item/rows']
                ),
                'denied_item' => new DraftItemFake('denied_item', self::DENIED_RULE, ['save' => 'test/denied/save']),
                'broken_item' => $this->brokenItem(),
                'odd_item' => new DraftItemFake('odd_item', 'Magento_Backend::admin', ['save' => '../save']),
            ]]),
            new WizardUrls($urlBuilder, new ScopeIdFactoryFake()),
            $formKey,
            $logger
        );
    }

    /**
     * An item whose endpoints cannot be read
     *
     * @return DraftItemFake
     */
    private function brokenItem(): DraftItemFake
    {
        return new class ('broken_item') extends DraftItemFake {
            /**
             * @inheritDoc
             */
            public function getEndpoints(): array
            {
                throw new \RuntimeException('The item\'s module is not set up.');
            }
        };
    }
}
