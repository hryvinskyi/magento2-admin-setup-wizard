<?php
/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

declare(strict_types=1);

namespace Hryvinskyi\AdminSetupWizard\Test\Unit\Model\Page;

use Hryvinskyi\AdminSetupWizard\Api\Exception\InvalidDeclarationException;
use Hryvinskyi\AdminSetupWizard\Api\MergedContributionsInterface;
use Hryvinskyi\AdminSetupWizard\Api\WizardPageConfigInterface;
use Hryvinskyi\AdminSetupWizard\Model\Page\WizardIsland;
use Hryvinskyi\AdminSetupWizard\Test\Unit\Fake\ContractPage;
use Hryvinskyi\AdminSetupWizard\Test\Unit\Fake\ContributionFake;
use Hryvinskyi\AdminUi\Api\Page\ImportMapBuilderInterface;
use Hryvinskyi\AdminUi\Api\Page\IslandInterface;
use PHPUnit\Framework\TestCase;

/**
 * The island of one wizard's page: its name, root class and entry are the frame's; its modules, stylesheets and two
 * lines come from the wizard's contributions, put together once; its page part is the wizard's page configuration for
 * the request's scope; an import of a kit specifier, or a configuration that is not JSON data, fails that wizard
 *
 * @phpstan-import-type Merged from MergedContributionsInterface
 */
class WizardIslandTest extends TestCase
{
    /**
     * The name, root class and entry module are the frame's, and each is one the page host accepts
     *
     * @return void
     */
    public function testNameRootClassAndEntryAreTheFrames(): void
    {
        $island = $this->island('test_wizard');

        self::assertSame('admin-setup-wizard', $island->getName());
        self::assertSame('admin-setup-wizard', $island->getRootClass());
        self::assertSame('Hryvinskyi_AdminSetupWizard::js/wizard/wizard.js', $island->getEntry());
        self::assertMatchesRegularExpression(IslandInterface::NAME_PATTERN, $island->getName());
        self::assertMatchesRegularExpression(IslandInterface::ROOT_CLASS_PATTERN, $island->getRootClass());
        self::assertMatchesRegularExpression(ImportMapBuilderInterface::FILE_ID_PATTERN, $island->getEntry());
    }

    /**
     * The modules and stylesheets are the merged contributions', the frame's first; the two lines are the frame's
     * phrases
     *
     * @return void
     */
    public function testModulesStylesAndLinesComeFromTheContributions(): void
    {
        $island = $this->island('test_wizard');

        self::assertSame(
            [
                '@hryvinskyi/admin-setup-wizard' => 'Frame_Module::js/sdk.js',
                '@test/wizard-plugin' => 'Test_Module::js/wizard-plugin.js',
            ],
            $island->getImports()
        );
        self::assertSame(['Frame_Module::css/frame.css', 'Test_Module::css/wizard-plugin.css'], $island->getStyles());
        self::assertSame('Loading the setup wizard…', $island->getLoadingText());
        self::assertSame(
            'The setup wizard could not start. Reload the page, or use the advanced settings.',
            $island->getFailedText()
        );
    }

    /**
     * The page part is the page configuration of the island's wizard at the request's scope
     *
     * @return void
     */
    public function testConfigIsThePageConfigurationAtTheRequestsScope(): void
    {
        $contract = new ContractPage();

        $config = $this->island('test_wizard', '1', '1')->getConfig();

        self::assertEquals($contract->pageConfig()->forWizard('test_wizard', '1', '1'), $config);
        self::assertSame('store:1', $config['initialScope'] ?? null);
        self::assertSame('default', $this->island('other_wizard', null, '1')->getConfig()['initialScope'] ?? null);
    }

    /**
     * Every part the host reads is answered from one putting-together of the contributions
     *
     * @return void
     */
    public function testContributionsArePutTogetherOnce(): void
    {
        $merged = new class ((new ContractPage())->merged()) implements MergedContributionsInterface {
            /**
             * How often the contributions were put together
             *
             * @var int
             */
            public int $calls = 0;

            /**
             * @param MergedContributionsInterface $inner
             */
            public function __construct(
                private readonly MergedContributionsInterface $inner
            ) {
            }

            /**
             * @inheritDoc
             */
            public function forWizard(string $wizardId): array
            {
                ++$this->calls;

                return $this->inner->forWizard($wizardId);
            }
        };
        $island = new WizardIsland((new ContractPage())->pageConfig(), $merged, 'test_wizard');

        $island->getImports();
        $island->getStyles();
        $island->getLoadingText();
        $island->getFailedText();

        self::assertSame(1, $merged->calls);
    }

    /**
     * A contribution importing one of the kit's specifiers fails its wizard's island, naming the wizard and the
     * specifier
     *
     * @return void
     */
    public function testKitSpecifierInAContributionFailsItsWizard(): void
    {
        $contract = new ContractPage();
        $merged = $contract->merged(['test_wizard' => [
            'test' => new ContributionFake([], [], ['preact/hooks' => 'Test_Module::js/hooks.js']),
        ]]);
        $island = new WizardIsland($contract->pageConfig(), $merged, 'test_wizard');

        try {
            $island->getImports();
            self::fail('An island whose contribution imports a kit specifier was read.');
        } catch (InvalidDeclarationException $fault) {
            self::assertSame(InvalidDeclarationException::REASON_CONTRIBUTION, $fault->getReason());
            self::assertStringContainsString('"test_wizard"', $fault->getMessage());
            self::assertStringContainsString('"preact/hooks"', $fault->getMessage());
        }
        self::assertSame(
            ['@hryvinskyi/admin-setup-wizard'],
            array_keys((new WizardIsland($contract->pageConfig(), $merged, 'other_wizard'))->getImports())
        );
    }

    /**
     * A page configuration holding something that is not JSON data fails the wizard's island, naming where it sits
     *
     * @return void
     */
    public function testConfigurationThatIsNotJsonDataFailsTheWizard(): void
    {
        $pageConfig = $this->createMock(WizardPageConfigInterface::class);
        $pageConfig->method('forWizard')->willReturnCallback(
            static function (): array {
                /** @var array<string, mixed> $config */
                $config = ['state' => ['items' => ['test_item' => ['handle' => new \SplQueue()]]]];

                return $config;
            }
        );
        $island = new WizardIsland($pageConfig, (new ContractPage())->merged(), 'test_wizard');

        $this->expectException(InvalidDeclarationException::class);
        $this->expectExceptionMessage('"test_wizard" holds SplQueue at page.state.items.test_item.handle');

        $island->getConfig();
    }

    /**
     * The island of a wizard of the contract's fixture page, at a scope
     *
     * @param string $wizardId
     * @param mixed $website
     * @param mixed $store
     * @return WizardIsland
     */
    private function island(string $wizardId, mixed $website = null, mixed $store = null): WizardIsland
    {
        $contract = new ContractPage();

        return new WizardIsland($contract->pageConfig(), $contract->merged(), $wizardId, $website, $store);
    }
}
