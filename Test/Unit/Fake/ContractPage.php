<?php
/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

declare(strict_types=1);

namespace Hryvinskyi\AdminSetupWizard\Test\Unit\Fake;

use Hryvinskyi\AdminSetupWizard\Api\WizardContributionInterface;
use Hryvinskyi\AdminSetupWizard\Api\WizardSessionInterface;
use Hryvinskyi\AdminSetupWizard\Api\WizardStateInterface;
use Hryvinskyi\AdminSetupWizard\Model\Page\Contributions;
use Hryvinskyi\AdminSetupWizard\Model\Page\InitialScope;
use Hryvinskyi\AdminSetupWizard\Model\Page\MergedContributions;
use Hryvinskyi\AdminSetupWizard\Model\Page\WizardPageConfig;
use Hryvinskyi\AdminSetupWizard\Model\Wizard\WizardDefinitions;

/**
 * The fixture wizard of the page contracts (`Test/_contract/page-config.json`, `Test/_contract/wizard-page.html`):
 * `test_wizard` (every scope) and `other_wizard` (the default scope alone), a small frame, the test plug-in's
 * contribution, a state with one setting and a draft item, and a session document of fixed addresses
 */
class ContractPage
{
    private const ADMIN = 'https://admin.test/admin/';
    private const DEFINITION = [
        'title' => 'Set up the test feature',
        'breadcrumbs' => ['Stores', 'Test feature', 'Setup'],
        'icon' => 'sliders',
        'acl_resource' => 'Magento_Backend::stores',
        'menu_id' => 'Magento_Backend::stores',
        'config_section' => 'test_section',
        'close_route' => 'adminhtml/dashboard/index',
    ];

    /**
     * Build the page configuration over the fixture's parts
     *
     * @param array<mixed>|null $contributions The registrations; null for the test plug-in's contribution alone
     * @param WizardContributionInterface|null $frame Null for the fixture's small frame
     * @param \Closure(string): void|null $onStateRead Told each wizard the state is read for
     * @return WizardPageConfig
     */
    public function pageConfig(
        ?array $contributions = null,
        ?WizardContributionInterface $frame = null,
        ?\Closure $onStateRead = null
    ): WizardPageConfig {
        return new WizardPageConfig(
            new WizardDefinitions(new WizardDefinitionFactoryFake(), [
                'test_wizard' => self::DEFINITION,
                'other_wizard' => ['reach' => 'default'] + self::DEFINITION,
            ]),
            $this->merged($contributions, $frame),
            $this->state($onStateRead ?? static function (string $wizardId): void {
            }),
            $this->session(),
            new InitialScope(),
            new LocaleFake('en_US')
        );
    }

    /**
     * Put the fixture's contributions together behind its frame
     *
     * @param array<mixed>|null $contributions The registrations; null for the test plug-in's contribution alone
     * @param WizardContributionInterface|null $frame Null for the fixture's small frame
     * @return MergedContributions
     */
    public function merged(
        ?array $contributions = null,
        ?WizardContributionInterface $frame = null
    ): MergedContributions {
        return new MergedContributions(
            new Contributions($contributions ?? ['test_wizard' => ['test' => $this->contribution()]]),
            $frame ?? $this->frame()
        );
    }

    /**
     * The fixture's frame: its two lines, the SDK and its stylesheet
     *
     * @return ContributionFake
     */
    public function frame(): ContributionFake
    {
        return new ContributionFake(
            [
                'frame.loading' => 'Loading the setup wizard…',
                'frame.failed' => 'The setup wizard could not start. Reload the page, or use the advanced settings.',
            ],
            [],
            ['@hryvinskyi/admin-setup-wizard' => 'Frame_Module::js/sdk.js'],
            ['Frame_Module::css/frame.css']
        );
    }

    /**
     * The test plug-in's contribution: wording, the plug-in with its module, a stylesheet and per-scope data
     *
     * @return ContributionFake
     */
    public function contribution(): ContributionFake
    {
        return new ContributionFake(
            ['test.step.title' => 'Store identity', 'test.step.intro' => 'The name and city %1 shows.'],
            ['test_plugin' => '@test/wizard-plugin'],
            ['@test/wizard-plugin' => 'Test_Module::js/wizard-plugin.js'],
            ['Test_Module::css/wizard-plugin.css'],
            ['test_plugin' => ['default' => ['limit' => 3], 'store:1' => ['limit' => 5]]]
        );
    }

    /**
     * A state that offers every scope to `test_wizard` and the default scope alone to `other_wizard`
     *
     * @param \Closure(string): void $onRead
     * @return WizardStateInterface
     */
    private function state(\Closure $onRead): WizardStateInterface
    {
        return new class ($onRead) implements WizardStateInterface {
            /**
             * @param \Closure(string): void $onRead
             */
            public function __construct(
                private readonly \Closure $onRead
            ) {
            }

            /**
             * @inheritDoc
             */
            public function forWizard(string $wizardId): array
            {
                ($this->onRead)($wizardId);
                $scopes = [
                    [
                        'id' => 'default',
                        'type' => 'default',
                        'name' => 'Default Config',
                        'code' => '',
                        'parent' => null,
                    ],
                    [
                        'id' => 'website:1',
                        'type' => 'website',
                        'name' => 'Main Website',
                        'code' => 'base',
                        'domain' => 'shop.test',
                        'parent' => 'default',
                    ],
                    [
                        'id' => 'store:1',
                        'type' => 'store',
                        'name' => 'English',
                        'code' => 'en',
                        'parent' => 'website:1',
                    ],
                ];

                return [
                    'scopes' => $wizardId === 'test_wizard' ? $scopes : [$scopes[0]],
                    'settings' => [[
                        'key' => 'store_name',
                        'path' => 'general/store_information/name',
                        'kind' => 'text',
                        'step' => 'identity',
                        'label' => 'Store Name',
                        'options' => [],
                        'reach' => 'store',
                        'builtIn' => '',
                        'values' => ['default' => 'Test Shop', 'store:1' => 'Test Shop EN'],
                        'locks' => new \stdClass(),
                    ]],
                    'items' => ['test_item' => ['rows' => [['code' => 'one', 'enabled' => true]]]],
                ];
            }
        };
    }

    /**
     * The session document of the contract, the same for every wizard
     *
     * @return WizardSessionInterface
     */
    private function session(): WizardSessionInterface
    {
        return new class (self::ADMIN) implements WizardSessionInterface {
            /**
             * @param string $admin
             */
            public function __construct(
                private readonly string $admin
            ) {
            }

            /**
             * @inheritDoc
             */
            public function describe(string $wizardId): array
            {
                $config = $this->admin . 'admin/system_config/edit/section/test_section/';
                $close = $this->admin . 'admin/dashboard/index/';

                return [
                    'formKey' => 'aBcD1234eFgH5678',
                    'endpoints' => [
                        'save' => $this->admin . 'hryvinskyi_setup_wizard/wizard/save/id/test_wizard/key/0f1e2d/',
                        'session' => $this->admin . 'hryvinskyi_setup_wizard/wizard/session/id/test_wizard/',
                        'items' => ['test_item' => ['save' => $this->admin . 'test/item/save/key/3c4b5a/']],
                    ],
                    'links' => [
                        'advanced' => [
                            'default' => $config . 'key/9a8b7c/',
                            'website:1' => $config . 'website/1/key/9a8b7c/',
                            'store:1' => $config . 'store/1/key/9a8b7c/',
                        ],
                        'close' => [
                            'default' => $close . 'key/6d5e4f/',
                            'website:1' => $close . 'website/1/key/6d5e4f/',
                            'store:1' => $close . 'store/1/key/6d5e4f/',
                        ],
                    ],
                ];
            }
        };
    }
}
