<?php
/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

declare(strict_types=1);

namespace Hryvinskyi\AdminSetupWizard\Test\Integration\Fixture;

use Hryvinskyi\AdminSetupWizard\Model\Page\Contribution;
use Hryvinskyi\AdminSetupWizard\Model\Page\Contributions;
use Hryvinskyi\AdminSetupWizard\Model\Page\MergedContributions;
use Hryvinskyi\AdminSetupWizard\Model\Page\WizardPageConfig;
use Hryvinskyi\AdminUi\ViewModel\IslandPage;
use Magento\TestFramework\Helper\Bootstrap;
use Magento\TestFramework\ObjectManager;

/**
 * Registers contributions to the test wizards' pages by configuring the object manager, and takes them away again
 *
 * The test plug-in `test_plugin` contributes to `test_wizard` alone, as `di.xml` data would: a phrase, the plug-in
 * loaded as `@test/wizard-plugin`, that module's file id, a stylesheet and extension data. Its files do not exist; the
 * page only asks for them. Every service that holds the contributions is dropped on the way in and out, so the next
 * one built sees the registrations in force.
 */
trait DeclaresTestContributions
{
    /**
     * Register the test plug-in's contribution to `test_wizard`
     *
     * @return void
     */
    private function declareTestContributions(): void
    {
        $this->registerContributions(['test_wizard' => ['test_plugin' => $this->testContribution([])]]);
    }

    /**
     * Register the test plug-in's contribution and a second one that gives its phrase another text, so the
     * contributions to `test_wizard` clash; `other_wizard` gets a contribution of its own
     *
     * @return void
     */
    private function declareClashingContributions(): void
    {
        $this->registerContributions([
            'test_wizard' => [
                'test_plugin' => $this->testContribution([]),
                'rival' => $this->testContribution(['test.step.title' => 'Another title']),
            ],
            'other_wizard' => ['other' => $this->contribution(['other.step.title' => 'Other step'])],
        ]);
    }

    /**
     * Get the test plug-in's module, as the frame imports it
     *
     * @return string
     */
    private function pluginSpecifier(): string
    {
        return '@test/wizard-plugin';
    }

    /**
     * Take the contributions away
     *
     * @return void
     */
    private function forgetTestContributions(): void
    {
        $this->dropPageServices();
        $this->contributionsObjectManager()->removeSharedInstance(Contributions::class);
    }

    /**
     * Register contributions, keyed by wizard id, then name
     *
     * @param array<string, array<string, Contribution>> $contributions
     * @return void
     */
    private function registerContributions(array $contributions): void
    {
        $objectManager = $this->contributionsObjectManager();
        $this->dropPageServices();
        $objectManager->addSharedInstance(
            $objectManager->create(Contributions::class, ['contributions' => $contributions]),
            Contributions::class
        );
    }

    /**
     * The test plug-in's contribution, with the phrases given in place of its own
     *
     * @param array<string, string> $phrases
     * @return Contribution
     */
    private function testContribution(array $phrases): Contribution
    {
        return $this->contribution(
            $phrases + ['test.step.title' => 'Store identity'],
            ['test_plugin' => $this->pluginSpecifier()],
            [$this->pluginSpecifier() => 'Hryvinskyi_AdminSetupWizard::js/test/wizard-plugin.js'],
            ['main' => 'Hryvinskyi_AdminSetupWizard::css/test/wizard-plugin.css'],
            ['test_plugin' => ['default' => ['limit' => 3]]]
        );
    }

    /**
     * Build a contribution through the container, as `di.xml` data builds one
     *
     * @param array<string, string> $phrases
     * @param array<string, string> $plugins
     * @param array<string, string> $imports
     * @param array<string, string> $styles
     * @param array<string, mixed> $extensionData
     * @return Contribution
     */
    private function contribution(
        array $phrases,
        array $plugins = [],
        array $imports = [],
        array $styles = [],
        array $extensionData = []
    ): Contribution {
        $contribution = $this->contributionsObjectManager()->create(Contribution::class, [
            'phrases' => $phrases,
            'plugins' => $plugins,
            'imports' => $imports,
            'styles' => $styles,
            'extensionData' => $extensionData,
        ]);
        self::assertInstanceOf(Contribution::class, $contribution);

        return $contribution;
    }

    /**
     * Drop every service that holds the contributions, and the page host that holds the island built from them
     *
     * @return void
     */
    private function dropPageServices(): void
    {
        $objectManager = $this->contributionsObjectManager();
        foreach ([MergedContributions::class, WizardPageConfig::class, IslandPage::class] as $type) {
            $objectManager->removeSharedInstance($type);
        }
    }

    /**
     * Get the test framework's object manager
     *
     * @return ObjectManager
     */
    private function contributionsObjectManager(): ObjectManager
    {
        $objectManager = Bootstrap::getObjectManager();
        self::assertInstanceOf(ObjectManager::class, $objectManager);

        return $objectManager;
    }
}
