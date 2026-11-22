<?php
/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

declare(strict_types=1);

namespace Hryvinskyi\AdminSetupWizard\Test\Unit\Controller\Adminhtml\Wizard;

use Hryvinskyi\AdminSetupWizard\Api\Exception\InvalidDeclarationException;
use Hryvinskyi\AdminSetupWizard\Api\WizardAccessInterface;
use Hryvinskyi\AdminSetupWizard\Controller\Adminhtml\Wizard\Index;
use Hryvinskyi\AdminSetupWizard\Model\Page\WizardIslandFactoryInterface;
use Hryvinskyi\AdminSetupWizard\Model\Wizard\WizardDefinitions;
use Hryvinskyi\AdminSetupWizard\Test\Unit\Fake\WizardDefinitionFactoryFake;
use Hryvinskyi\AdminUi\Api\Page\IslandInterface;
use Hryvinskyi\AdminUi\Api\Page\IslandPageInterface;
use Magento\Backend\App\Action\Context;
use Magento\Backend\Model\View\Result\Page;
use Magento\Framework\App\RequestInterface;
use Magento\Framework\View\Page\Config as PageConfig;
use Magento\Framework\View\Page\Title;
use Magento\Framework\View\Result\PageFactory;
use PHPUnit\Framework\TestCase;

/**
 * The page's action opens the admin page host with the island of the wizard and the scope the request names before it
 * creates the page, then renders it under the definition's menu item, breadcrumbs and title; a page that cannot be
 * opened is never created
 */
class WizardIndexTest extends TestCase
{
    /**
     * What the action did to the page, in order
     *
     * @var list<array<int, string>>
     */
    private array $done = [];

    /**
     * The island the factory created last
     *
     * @var IslandInterface|null
     */
    private ?IslandInterface $island = null;

    /**
     * The host is opened with the island of the request's wizard and scope parameters, then the page is dressed from
     * the definition
     *
     * @return void
     */
    public function testOpensTheHostWithTheWizardsIslandAndDressesThePage(): void
    {
        $islandPage = $this->createMock(IslandPageInterface::class);
        $islandPage->expects(self::once())->method('open')->willReturnCallback(
            function (IslandInterface $island): void {
                self::assertSame($this->island, $island, 'the island the factory created for the request');
                $this->done[] = ['open'];
            }
        );

        $page = $this->index($islandPage)->execute();

        self::assertInstanceOf(Page::class, $page);
        self::assertSame([
            ['island', 'test_wizard', '1', ''],
            ['open'],
            ['create'],
            ['menu', 'Magento_Backend::stores'],
            ['breadcrumb', 'Stores', 'Stores'],
            ['breadcrumb', 'Test', 'Test'],
            ['title', 'Set up the test feature'],
        ], $this->done);
    }

    /**
     * A wizard whose page cannot be opened fails the request before any page is created
     *
     * @return void
     */
    public function testPageThatCannotBeOpenedIsNeverCreated(): void
    {
        $islandPage = $this->createMock(IslandPageInterface::class);
        $islandPage->method('open')->willThrowException(new InvalidDeclarationException(
            InvalidDeclarationException::REASON_CONTRIBUTION_CLASH,
            'The wizard "test_wizard" is given the phrase "a" with different values.'
        ));

        try {
            $this->index($islandPage)->execute();
            self::fail('A page that cannot be opened was rendered.');
        } catch (InvalidDeclarationException) {
            self::assertSame([['island', 'test_wizard', '1', '']], $this->done);
        }
    }

    /**
     * The action over a request for `test_wizard` opened from a website's configuration page
     *
     * @param IslandPageInterface $islandPage
     * @return Index
     */
    private function index(IslandPageInterface $islandPage): Index
    {
        $request = $this->createMock(RequestInterface::class);
        $request->method('getParam')->willReturnCallback(
            static fn (string $key, mixed $default = null): mixed => ['id' => 'test_wizard', 'website' => '1'][$key]
                ?? $default
        );
        $context = $this->createMock(Context::class);
        $context->method('getRequest')->willReturn($request);

        return new Index(
            $context,
            $this->createMock(WizardAccessInterface::class),
            new WizardDefinitions(new WizardDefinitionFactoryFake(), ['test_wizard' => [
                'title' => 'Set up the test feature',
                'breadcrumbs' => ['Stores', 'Test'],
                'acl_resource' => 'Magento_Backend::stores',
                'menu_id' => 'Magento_Backend::stores',
                'config_section' => 'general',
                'close_route' => 'adminhtml/dashboard/index',
            ]]),
            $islandPage,
            $this->islands(),
            $this->pageFactory()
        );
    }

    /**
     * An island factory that records the wizard and scope it is asked for
     *
     * @return WizardIslandFactoryInterface
     */
    private function islands(): WizardIslandFactoryInterface
    {
        $islands = $this->createMock(WizardIslandFactoryInterface::class);
        $islands->method('create')->willReturnCallback(
            function (string $wizardId, mixed $website, mixed $store): IslandInterface {
                $this->done[] = [
                    'island',
                    $wizardId,
                    is_string($website) ? $website : '',
                    is_string($store) ? $store : '',
                ];

                return $this->island = $this->createMock(IslandInterface::class);
            }
        );

        return $islands;
    }

    /**
     * A page factory whose admin page records what it is given
     *
     * @return PageFactory
     */
    private function pageFactory(): PageFactory
    {
        $title = $this->createMock(Title::class);
        $title->method('prepend')->willReturnCallback(function (mixed $text): void {
            $this->done[] = ['title', is_scalar($text) ? (string) $text : ''];
        });
        $config = $this->createMock(PageConfig::class);
        $config->method('getTitle')->willReturn($title);
        $page = $this->createMock(Page::class);
        $page->method('getConfig')->willReturn($config);
        $page->method('setActiveMenu')->willReturnCallback(function (mixed $itemId) use ($page): Page {
            $this->done[] = ['menu', is_scalar($itemId) ? (string) $itemId : ''];

            return $page;
        });
        $page->method('addBreadcrumb')->willReturnCallback(
            function (mixed $label, mixed $title) use ($page): Page {
                $this->done[] = [
                    'breadcrumb',
                    is_scalar($label) ? (string) $label : '',
                    is_scalar($title) ? (string) $title : '',
                ];

                return $page;
            }
        );
        $factory = $this->createMock(PageFactory::class);
        $factory->method('create')->willReturnCallback(function () use ($page): Page {
            $this->done[] = ['create'];

            return $page;
        });

        return $factory;
    }
}
