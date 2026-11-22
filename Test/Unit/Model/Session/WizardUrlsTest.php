<?php
/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

declare(strict_types=1);

namespace Hryvinskyi\AdminSetupWizard\Test\Unit\Model\Session;

use Hryvinskyi\AdminSetupWizard\Api\Data\ScopeType;
use Hryvinskyi\AdminSetupWizard\Model\Session\WizardUrls;
use Hryvinskyi\AdminSetupWizard\Model\Wizard\WizardDefinition;
use Hryvinskyi\AdminSetupWizard\Test\Unit\Fake\ScopeIdFactoryFake;
use Magento\Backend\Model\UrlInterface;
use PHPUnit\Framework\TestCase;

/**
 * The admin's URL builder keeps its secret-key switch between calls and does not set it again for an address it
 * answers from its cache; every address still carries the key, the session's alone does not, whatever was built
 * before, and the builder is left adding keys
 */
class WizardUrlsTest extends TestCase
{
    /**
     * Whether the fake builder adds the key
     *
     * @var bool
     */
    private bool $keysOn = false;

    /**
     * Built after the switch was left off, the addresses still carry the key, the session's alone does not
     *
     * @return void
     */
    public function testKeyFollowsTheAddressNotTheBuildersLastState(): void
    {
        $urls = new WizardUrls($this->urlBuilder(), new ScopeIdFactoryFake());
        $wizard = new WizardDefinition(
            'test_wizard',
            'Set up',
            [],
            '',
            'Magento_Backend::stores',
            'Magento_Backend::stores',
            'general',
            'adminhtml/dashboard/index',
            ScopeType::Store
        );

        $endpoints = $urls->getRequestEndpoints($wizard, ['test_item' => ['save' => 'test/item/save']]);
        $links = $urls->getLinks($wizard, [
            ['id' => 'default', 'type' => 'default', 'name' => 'Default', 'code' => '', 'parent' => null],
        ]);

        self::assertStringEndsWith('/key/k', $endpoints['save']);
        self::assertStringNotContainsString('/key/', $endpoints['session']);
        self::assertSame(['test_item' => ['save' => 'test/item/save/key/k']], (array) $endpoints['items']);
        self::assertStringEndsWith('/key/k', $links['advanced']['default']);
        self::assertStringEndsWith('/key/k', $links['close']['default']);
        self::assertTrue($this->keysOn, 'the builder is left adding keys');
    }

    /**
     * A builder that adds the key while its switch is on and is never switched by the parameters it is given, as on a
     * cache hit
     *
     * @return UrlInterface
     */
    private function urlBuilder(): UrlInterface
    {
        $urlBuilder = $this->createMock(UrlInterface::class);
        $urlBuilder->method('turnOnSecretKey')->willReturnCallback(function () use ($urlBuilder): UrlInterface {
            $this->keysOn = true;

            return $urlBuilder;
        });
        $urlBuilder->method('turnOffSecretKey')->willReturnCallback(function () use ($urlBuilder): UrlInterface {
            $this->keysOn = false;

            return $urlBuilder;
        });
        $urlBuilder->method('getUrl')->willReturnCallback(
            function (?string $route = null, ?array $params = null): string {
                $path = (string) $route;
                foreach ($params ?? [] as $name => $value) {
                    $path .= $name === '_nosecret' ? '' : '/' . $name . '/' . (is_scalar($value) ? $value : '');
                }

                return $this->keysOn ? $path . '/key/k' : $path;
            }
        );

        return $urlBuilder;
    }
}
