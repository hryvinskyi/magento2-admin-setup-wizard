<?php
/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

declare(strict_types=1);

namespace Hryvinskyi\AdminSetupWizard\Test\Integration\Page;

use Hryvinskyi\AdminSetupWizard\Api\WizardPageConfigInterface;
use Hryvinskyi\AdminSetupWizard\Model\Session\WizardSession;
use Hryvinskyi\AdminSetupWizard\Model\Setting\WizardState;
use Hryvinskyi\AdminSetupWizard\Model\Wizard\WizardDefinitions;
use Hryvinskyi\AdminSetupWizard\Test\Integration\Fixture\DeclaresTestContributions;
use Hryvinskyi\AdminSetupWizard\Test\Unit\Fake\DictionaryRenderer;
use Magento\Backend\Model\Auth;
use Magento\Framework\Phrase;
use Magento\Framework\Phrase\RendererInterface;
use Magento\TestFramework\Bootstrap as TestBootstrap;
use Magento\TestFramework\Fixture\AppArea;
use Magento\TestFramework\Fixture\AppIsolation;
use Magento\TestFramework\Fixture\DbIsolation;
use Magento\TestFramework\Helper\Bootstrap;
use Magento\TestFramework\ObjectManager;
use PHPUnit\Framework\TestCase;

/**
 * The wizard's title, the frame's wording and a contribution declared as data arrive in the source language and are
 * translated into the locale active when the page configuration is built: the shared objects that hold them, built
 * while another locale was active, answer in the new one
 */
#[AppArea('adminhtml'), AppIsolation(true), DbIsolation(true)]
class TranslatedWordingTest extends TestCase
{
    use DeclaresTestContributions;

    /**
     * The renderer phrases had before the test
     *
     * @var RendererInterface|null
     */
    private ?RendererInterface $renderer = null;

    /**
     * Remember the renderer, sign in as the administrator who opens the page, and declare the test wizards and the
     * test plug-in's contribution
     *
     * @return void
     */
    protected function setUp(): void
    {
        $this->renderer = Phrase::getRenderer();
        $auth = $this->testObjectManager()->get(Auth::class);
        self::assertInstanceOf(Auth::class, $auth);
        $auth->login(TestBootstrap::ADMIN_NAME, TestBootstrap::ADMIN_PASSWORD);
        $this->declareWizard();
        $this->declareTestContributions();
    }

    /**
     * Take the declarations away, sign out and restore the renderer
     *
     * @return void
     */
    protected function tearDown(): void
    {
        $this->forgetTestContributions();
        $this->dropWizardServices();
        $this->testObjectManager()->removeSharedInstance(WizardDefinitions::class);
        $auth = $this->testObjectManager()->get(Auth::class);
        self::assertInstanceOf(Auth::class, $auth);
        $auth->logout();
        if ($this->renderer !== null) {
            Phrase::setRenderer($this->renderer);
        }
    }

    /**
     * A page configuration built after the locale changed reads in the new locale, from the same shared objects
     *
     * @return void
     */
    public function testPageConfigurationReadsInTheActiveLocale(): void
    {
        $pageConfig = $this->testObjectManager()->get(WizardPageConfigInterface::class);
        self::assertInstanceOf(WizardPageConfigInterface::class, $pageConfig);
        $english = $pageConfig->forWizard('test_wizard', null, null);
        self::assertSame('Set up the test feature', $english['wizard']['title']);
        self::assertIsArray($english['phrases']);
        self::assertSame('Store identity', $english['phrases']['test.step.title'] ?? null);

        Phrase::setRenderer(new DictionaryRenderer([
            'Set up the test feature' => 'Configurer la fonction de test',
            'Store identity' => 'Identité de la boutique',
            'Loading the setup wizard…' => 'Chargement de l’assistant…',
        ]));
        $french = $pageConfig->forWizard('test_wizard', null, null);

        self::assertSame('Configurer la fonction de test', $french['wizard']['title']);
        self::assertIsArray($french['phrases']);
        self::assertSame('Identité de la boutique', $french['phrases']['test.step.title'] ?? null);
        self::assertSame('Chargement de l’assistant…', $french['phrases']['frame.loading'] ?? null);
    }

    /**
     * Declare `test_wizard`, with no settings, under the Stores rule the administrator's role allows
     *
     * @return void
     */
    private function declareWizard(): void
    {
        $objectManager = $this->testObjectManager();
        $this->dropWizardServices();
        $objectManager->addSharedInstance(
            $objectManager->create(WizardDefinitions::class, ['definitions' => ['test_wizard' => [
                'title' => 'Set up the test feature',
                'acl_resource' => 'Magento_Backend::stores',
                'menu_id' => 'Magento_Backend::stores',
                'config_section' => 'general',
                'close_route' => 'adminhtml/dashboard/index',
            ]]]),
            WizardDefinitions::class
        );
    }

    /**
     * Drop the services that hold the wizard registry
     *
     * @return void
     */
    private function dropWizardServices(): void
    {
        foreach ([WizardState::class, WizardSession::class] as $type) {
            $this->testObjectManager()->removeSharedInstance($type);
        }
    }

    /**
     * Get the test framework's object manager
     *
     * @return ObjectManager
     */
    private function testObjectManager(): ObjectManager
    {
        $objectManager = Bootstrap::getObjectManager();
        self::assertInstanceOf(ObjectManager::class, $objectManager);

        return $objectManager;
    }
}
