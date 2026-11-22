<?php
/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

declare(strict_types=1);

namespace Hryvinskyi\AdminSetupWizard\Test\Unit\Model\Setting;

use Hryvinskyi\AdminSetupWizard\Api\BuiltInDefaultsInterface;
use Hryvinskyi\AdminSetupWizard\Api\Data\ScopedValuesInterface;
use Hryvinskyi\AdminSetupWizard\Api\Data\ScopeIdInterface;
use Hryvinskyi\AdminSetupWizard\Api\Data\ScopeType;
use Hryvinskyi\AdminSetupWizard\Api\Data\SettingDescriptorInterface;
use Hryvinskyi\AdminSetupWizard\Api\Exception\InvalidDeclarationException;
use Hryvinskyi\AdminSetupWizard\Api\Exception\UnknownWizardException;
use Hryvinskyi\AdminSetupWizard\Api\SettingFieldsInterface;
use Hryvinskyi\AdminSetupWizard\Api\SettingLocksInterface;
use Hryvinskyi\AdminSetupWizard\Api\StoredSettingsInterface;
use Hryvinskyi\AdminSetupWizard\Api\WizardStateInterface;
use Hryvinskyi\AdminSetupWizard\Model\Item\DraftItems;
use Hryvinskyi\AdminSetupWizard\Model\Setting\Fields\OnePathFields;
use Hryvinskyi\AdminSetupWizard\Model\Setting\Kind\ChoiceKind;
use Hryvinskyi\AdminSetupWizard\Model\Setting\Kind\FlagKind;
use Hryvinskyi\AdminSetupWizard\Model\Setting\Kind\NumberKind;
use Hryvinskyi\AdminSetupWizard\Model\Setting\Kind\SecretKind;
use Hryvinskyi\AdminSetupWizard\Model\Setting\Kind\TextKind;
use Hryvinskyi\AdminSetupWizard\Model\Setting\PatternTranslator;
use Hryvinskyi\AdminSetupWizard\Model\Setting\ScopedValuesReader;
use Hryvinskyi\AdminSetupWizard\Model\Setting\SettingDescriptors;
use Hryvinskyi\AdminSetupWizard\Model\Setting\SettingFieldsPool;
use Hryvinskyi\AdminSetupWizard\Model\Setting\SettingKinds;
use Hryvinskyi\AdminSetupWizard\Model\Setting\WizardState;
use Hryvinskyi\AdminSetupWizard\Model\Wizard\WizardDefinitions;
use Hryvinskyi\AdminSetupWizard\Test\Unit\Fake\AccessFake;
use Hryvinskyi\AdminSetupWizard\Test\Unit\Fake\AuthorizationFake;
use Hryvinskyi\AdminSetupWizard\Test\Unit\Fake\DraftItemFake;
use Hryvinskyi\AdminSetupWizard\Test\Unit\Fake\PresentationFake;
use Hryvinskyi\AdminSetupWizard\Test\Unit\Fake\RecordingLogger;
use Hryvinskyi\AdminSetupWizard\Test\Unit\Fake\ScopedValuesFactoryFake;
use Hryvinskyi\AdminSetupWizard\Test\Unit\Fake\ScopeTreeFake;
use Hryvinskyi\AdminSetupWizard\Test\Unit\Fake\SettingDescriptorFactoryFake;
use Hryvinskyi\AdminSetupWizard\Test\Unit\Fake\WizardDefinitionFactoryFake;
use PHPUnit\Framework\TestCase;

/**
 * A wizard's state reports the scopes its reach offers and each setting the user may open, with each fact a scope has
 * of its own under that scope's id, never a scope outside the tree or the setting's reach, the deployment
 * configuration's value where it fixes a setting, a secret only as whether it is set, and the slice of each draft item
 * the user may see; it is the document the browser's parser is held to
 *
 * @phpstan-import-type State from WizardStateInterface
 * @phpstan-import-type Setting from WizardStateInterface
 */
class WizardStateTest extends TestCase
{
    private const CONTRACT = __DIR__ . '/../../../_contract/wizard-state.json';
    private const SECRET = 'n0t-for-the-browser';
    private const LOCK = 'Fixed by the deployment configuration.';
    private const ENABLED = 'test_section/general/enabled';
    private const LAYOUT = 'test_section/general/layout';
    private const LAYOUT_ALIAS = 'test_section/general/layout_alias';
    private const REFERENCE = 'test_section/general/reference';
    private const BATCH_SIZE = 'test_section/limits/batch_size';
    private const ACCESS_KEY = 'test_section/remote/access_key';
    private const DENIED_RULE = 'Magento_Backend::denied_items';
    private const DEFINITION = [
        'title' => 'Set up the test feature',
        'acl_resource' => 'Magento_Backend::admin',
        'menu_id' => 'Magento_Backend::stores',
        'config_section' => 'test_section',
        'close_route' => 'adminhtml/dashboard/index',
    ];

    /**
     * The state of a store-reach wizard with a setting of every kind is exactly the document the browser is held to
     *
     * @return void
     */
    public function testStateIsTheBrowserContract(): void
    {
        $contract = file_get_contents(self::CONTRACT);
        self::assertIsString($contract);

        self::assertSame(
            json_encode(json_decode($contract, false, 512, JSON_THROW_ON_ERROR), JSON_THROW_ON_ERROR),
            json_encode($this->state()->forWizard('test_wizard'), JSON_THROW_ON_ERROR)
        );
    }

    /**
     * A secret is reported only as whether it is set, never its value, anywhere in the state
     *
     * @return void
     */
    public function testSecretNeverAppears(): void
    {
        $json = json_encode($this->state()->forWizard('test_wizard'), JSON_THROW_ON_ERROR);

        self::assertStringNotContainsString(self::SECRET, $json);
        self::assertStringContainsString('"default":{"set":true}', $json);
    }

    /**
     * A default-reach wizard offers the default scope alone, whatever its settings' fields allow: every setting
     * reaches the default scope only, and rows and locks of websites and store views are not reported
     *
     * @return void
     */
    public function testDefaultReachWizardSeesTheDefaultScopeOnly(): void
    {
        $state = $this->state()->forWizard('other_wizard');
        $settings = $this->settings($state);

        self::assertSame(['default'], array_column($state['scopes'], 'id'));
        self::assertSame(['enabled', 'reference'], array_keys($settings));
        self::assertSame('default', $settings['enabled']['reach']);
        self::assertSame('{}', json_encode($settings['enabled']['values'], JSON_THROW_ON_ERROR));
        self::assertSame(['default' => 'REF-ONE'], $settings['reference']['values']);
        self::assertSame('{}', json_encode($settings['reference']['locks'], JSON_THROW_ON_ERROR));
    }

    /**
     * A setting whose configuration section the user may not open is not reported at all
     *
     * @return void
     */
    public function testSettingTheUserMayNotOpenIsLeftOut(): void
    {
        $state = $this->state([self::ACCESS_KEY, self::LAYOUT])->forWizard('test_wizard');

        self::assertSame(['enabled', 'reference', 'batch_size'], array_column($state['settings'], 'key'));
    }

    /**
     * A setting stored under a second path in a section the user may not open is left out as well, as the saver
     * refuses it
     *
     * @return void
     */
    public function testSettingWithASecondPathTheUserMayNotOpenIsLeftOut(): void
    {
        $handlers = ['test_wizard' => ['layout' => $this->twoPathHandler()]];
        $state = $this->state(['test_section/general/layout_alias'], $handlers)->forWizard('test_wizard');

        self::assertNotContains('layout', array_column($state['settings'], 'key'));
        self::assertContains('enabled', array_column($state['settings'], 'key'));
    }

    /**
     * Only the slices of items whose rule the user's role allows are reported; a provider that throws, or whose slice
     * JSON cannot carry, is logged with the wizard and the item and left out, and the wizard still opens; an empty
     * slice is an empty object
     *
     * @return void
     */
    public function testItemsTheUserMayNotSeeOrThatFailAreLeftOut(): void
    {
        $logger = new RecordingLogger();
        $state = $this->state([], [], $logger)->forWizard('test_wizard');
        $json = json_encode($state['items'], JSON_THROW_ON_ERROR);

        self::assertSame(['test_item', 'blank_item'], array_keys((array) $state['items']));
        self::assertStringContainsString('"blank_item":{}', $json);
        self::assertStringNotContainsString('denied', $json);
        self::assertSame(
            [['wizard' => 'test_wizard', 'item' => 'broken_item'], ['wizard' => 'test_wizard', 'item' => 'odd_item']],
            array_map(
                static fn (array $record): array => [
                    'wizard' => $record['context']['wizard'] ?? null,
                    'item' => $record['context']['item'] ?? null,
                ],
                $logger->records
            )
        );
        self::assertInstanceOf(\RuntimeException::class, $logger->records[0]['context']['exception'] ?? null);
        self::assertSame('{}', json_encode($this->state()->forWizard('other_wizard')['items'], JSON_THROW_ON_ERROR));
    }

    /**
     * A setting stored under several paths is locked wherever any of them is
     *
     * @return void
     */
    public function testLocksCoverEveryPathTheSettingIsStoredUnder(): void
    {
        $state = $this->state([], ['test_wizard' => ['layout' => $this->twoPathHandler()]])->forWizard('test_wizard');

        self::assertSame(['store:3' => self::LOCK], $this->settings($state)['layout']['locks']);
    }

    /**
     * A wrong declaration of one wizard fails that wizard, naming it and the setting, while the other answers
     *
     * @return void
     */
    public function testWrongDeclarationOfOneWizardLeavesTheOtherWorking(): void
    {
        $state = $this->state();

        try {
            $state->forWizard('broken_wizard');
            self::fail('A wizard with an unusable setting was answered.');
        } catch (InvalidDeclarationException $refusal) {
            self::assertSame(InvalidDeclarationException::REASON_KIND, $refusal->getReason());
            self::assertStringContainsString('"broken_wizard"', $refusal->getMessage());
            self::assertStringContainsString('"colour"', $refusal->getMessage());
        }
        self::assertCount(5, $state->forWizard('test_wizard')['settings']);
    }

    /**
     * A setting whose path has no field on the configuration page fails its wizard, naming the wizard and the setting
     *
     * @return void
     */
    public function testSettingWithoutAFieldNamesItsWizardAndKey(): void
    {
        try {
            $this->state()->forWizard('fieldless_wizard');
            self::fail('A setting without a field was reported.');
        } catch (InvalidDeclarationException $refusal) {
            self::assertSame(InvalidDeclarationException::REASON_FIELD, $refusal->getReason());
            self::assertStringContainsString('"nowhere" of the wizard "fieldless_wizard"', $refusal->getMessage());
            self::assertStringContainsString('test_section/general/nowhere', $refusal->getMessage());
        }
    }

    /**
     * A wizard nobody declared is unknown
     *
     * @return void
     */
    public function testUnknownWizardIsRefused(): void
    {
        $this->expectException(UnknownWizardException::class);

        $this->state()->forWizard('missing_wizard');
    }

    /**
     * The secret stored in the fixture
     *
     * @return string
     */
    public static function secret(): string
    {
        return self::SECRET;
    }

    /**
     * Read the settings of a state, keyed by setting key
     *
     * @param State $state
     * @return array<string, Setting>
     */
    private function settings(array $state): array
    {
        $settings = [];
        foreach ($state['settings'] as $setting) {
            $settings[$setting['key']] = $setting;
        }

        return $settings;
    }

    /**
     * Build the state over the real registries, kinds, handlers, translator and reader, with fakes of everything that
     * reads the platform
     *
     * Wizards: `test_wizard` (store reach, a setting of every kind), `other_wizard` (default reach), `broken_wizard`
     * (a setting of an unknown kind) and `fieldless_wizard` (a setting without a field).
     *
     * Draft items of `test_wizard`: `test_item` with rows, `denied_item` under a rule the user lacks, `broken_item`
     * whose provider fails, `odd_item` whose slice JSON cannot carry, and `blank_item` with an empty slice.
     *
     * @param list<string> $denied Config paths of settings the user may not open
     * @param array<mixed> $fields Field handlers keyed by setting key, keyed by wizard id
     * @param RecordingLogger|null $logger
     * @return WizardState
     */
    private function state(array $denied = [], array $fields = [], ?RecordingLogger $logger = null): WizardState
    {
        $presentation = $this->presentation();
        $kinds = new SettingKinds([
            'flag' => new FlagKind(),
            'choice' => new ChoiceKind($presentation),
            'text' => new TextKind(),
            'number' => new NumberKind(),
            'secret' => new SecretKind(),
        ]);

        return new WizardState(
            new WizardDefinitions(new WizardDefinitionFactoryFake(), [
                'test_wizard' => self::DEFINITION,
                'other_wizard' => self::DEFINITION + ['reach' => 'default'],
                'broken_wizard' => self::DEFINITION,
                'fieldless_wizard' => self::DEFINITION,
            ]),
            new SettingDescriptors(
                new SettingDescriptorFactoryFake(),
                $kinds,
                new PatternTranslator(),
                $this->declarations()
            ),
            new SettingFieldsPool(new OnePathFields($kinds, $presentation), $fields),
            $kinds,
            $presentation,
            new AccessFake($denied),
            new PatternTranslator(),
            new ScopedValuesReader(
                new ScopeTreeFake($this->scopes()),
                $this->storedSettings(),
                $this->builtInDefaults(),
                $this->locks(),
                new ScopedValuesFactoryFake()
            ),
            new DraftItems(new AuthorizationFake([self::DENIED_RULE]), ['test_wizard' => [
                'test_item' => new DraftItemFake('test_item', 'Magento_Backend::admin', ['save' => 'test/item/save'], [
                    'rows' => [['code' => 'one', 'enabled' => true], ['code' => 'two', 'enabled' => false]],
                ]),
                'denied_item' => new DraftItemFake('denied_item', self::DENIED_RULE, [], ['rows' => []]),
                'broken_item' => new DraftItemFake(
                    'broken_item',
                    'Magento_Backend::admin',
                    [],
                    [],
                    new \RuntimeException('The item table is gone.')
                ),
                'odd_item' => new DraftItemFake('odd_item', 'Magento_Backend::admin', [], ['ratio' => NAN]),
                'blank_item' => new DraftItemFake('blank_item'),
            ]]),
            $logger ?? new RecordingLogger()
        );
    }

    /**
     * The settings each wizard declares
     *
     * @return array<string, array<string, array<string, bool|int|string>>>
     */
    private function declarations(): array
    {
        return [
            'test_wizard' => [
                'enabled' => ['path' => self::ENABLED, 'kind' => 'flag', 'step' => 'basics'],
                'layout' => ['path' => self::LAYOUT, 'kind' => 'choice', 'step' => 'basics'],
                'reference' => [
                    'path' => self::REFERENCE,
                    'kind' => 'text',
                    'step' => 'details',
                    'pattern' => '/^REF-[A-Z0-9]+$/D',
                    'case_insensitive' => true,
                ],
                'batch_size' => [
                    'path' => self::BATCH_SIZE,
                    'kind' => 'number',
                    'step' => 'details',
                    'pattern' => '/^[0-9]+$/D',
                    'min' => 1,
                    'max' => 500,
                ],
                'access_key' => ['path' => self::ACCESS_KEY, 'kind' => 'secret', 'step' => 'connection'],
            ],
            'other_wizard' => [
                'enabled' => ['path' => self::ENABLED, 'kind' => 'flag', 'step' => 'basics'],
                'reference' => ['path' => self::REFERENCE, 'kind' => 'text', 'step' => 'basics'],
            ],
            'broken_wizard' => [
                'tint' => ['path' => self::LAYOUT, 'kind' => 'colour', 'step' => 'basics'],
            ],
            'fieldless_wizard' => [
                'nowhere' => ['path' => 'test_section/general/nowhere', 'kind' => 'text', 'step' => 'basics'],
            ],
        ];
    }

    /**
     * Two websites, the first with two store views, the second with one
     *
     * @return list<array{id: string, type: 'default'|'website'|'store', name: string, code: string,
     *     domain?: string, parent: string|null}>
     */
    private function scopes(): array
    {
        return [
            ['id' => 'default', 'type' => 'default', 'name' => 'Default Config', 'code' => '', 'parent' => null],
            ['id' => 'website:1', 'type' => 'website', 'name' => 'Main Website', 'code' => 'base',
                'domain' => 'shop.test', 'parent' => 'default'],
            ['id' => 'store:1', 'type' => 'store', 'name' => 'English', 'code' => 'en', 'parent' => 'website:1'],
            ['id' => 'store:2', 'type' => 'store', 'name' => 'French', 'code' => 'fr', 'parent' => 'website:1'],
            ['id' => 'website:2', 'type' => 'website', 'name' => 'Trade', 'code' => 'trade', 'parent' => 'default'],
            ['id' => 'store:3', 'type' => 'store', 'name' => 'Trade view', 'code' => 'trade_en',
                'parent' => 'website:2'],
        ];
    }

    /**
     * Fields for every declared path but the field-less one: a store-view flag with Yes and No, a store-view choice,
     * a store-view text, a default-only number and a website-only secret
     *
     * @return PresentationFake
     */
    private function presentation(): PresentationFake
    {
        return new PresentationFake([
            self::ENABLED => [
                'label' => 'Enabled',
                'options' => [['value' => '1', 'label' => 'Yes'], ['value' => '0', 'label' => 'No']],
                'reach' => ScopeType::Store,
            ],
            self::LAYOUT => PresentationFake::field('Layout', ScopeType::Store, ['compact', 'wide']),
            self::LAYOUT_ALIAS => PresentationFake::field('Layout alias'),
            self::REFERENCE => PresentationFake::field('Reference'),
            self::BATCH_SIZE => PresentationFake::field('Batch size', ScopeType::Default),
            self::ACCESS_KEY => PresentationFake::field('Access key', ScopeType::Website),
        ]);
    }

    /**
     * Stored rows, including rows of a deleted website and store view, a website row of a default-only setting and a
     * store-view row of a website-only one
     *
     * @return StoredSettingsInterface
     */
    private function storedSettings(): StoredSettingsInterface
    {
        return new class implements StoredSettingsInterface {
            /**
             * @inheritDoc
             */
            public function read(array $paths): array
            {
                $stored = [
                    'test_section/general/enabled' => ['store:1' => '0'],
                    'test_section/general/reference' => [
                        'default' => 'REF-ONE',
                        'website:1' => 'REF-TWO',
                        'website:2' => 'REF-STORED',
                        'store:99' => 'REF-ORPHAN',
                        'website:9' => 'REF-ORPHAN',
                    ],
                    'test_section/limits/batch_size' => ['default' => '50', 'website:1' => '60'],
                    'test_section/remote/access_key' => [
                        'default' => WizardStateTest::secret(),
                        'website:1' => '',
                        'store:2' => WizardStateTest::secret(),
                    ],
                ];

                return array_intersect_key($stored, array_flip($paths));
            }
        };
    }

    /**
     * Shipped values: the flag on, the first choice, a batch size
     *
     * @return BuiltInDefaultsInterface
     */
    private function builtInDefaults(): BuiltInDefaultsInterface
    {
        return new class implements BuiltInDefaultsInterface {
            /**
             * @inheritDoc
             */
            public function read(array $paths): array
            {
                $shipped = [
                    'test_section/general/enabled' => '1',
                    'test_section/general/layout' => 'compact',
                    'test_section/limits/batch_size' => '25',
                ];

                return array_map(
                    static fn (string $path): ?string => $shipped[$path] ?? null,
                    array_combine($paths, $paths)
                );
            }
        };
    }

    /**
     * Locks: the reference at the second website and at a store view outside the tree, the layout's second path at
     * the third store view
     *
     * @return SettingLocksInterface
     */
    private function locks(): SettingLocksInterface
    {
        return new class implements SettingLocksInterface {
            /**
             * @inheritDoc
             */
            public function read(array $paths, array $scopes): array
            {
                $lock = static fn (?string $value): array => [
                    'message' => 'Fixed by the deployment configuration.',
                    'value' => $value,
                ];

                return array_intersect_key([
                    'test_section/general/reference' => [
                        'website:2' => $lock('REF-LOCKED'),
                        'store:99' => $lock('REF-X'),
                    ],
                    'test_section/general/layout_alias' => ['store:3' => $lock('wide')],
                ], array_flip($paths));
            }
        };
    }

    /**
     * A handler that stores a setting under its own path and a second one
     *
     * @return SettingFieldsInterface
     */
    private function twoPathHandler(): SettingFieldsInterface
    {
        return new class implements SettingFieldsInterface {
            /**
             * @inheritDoc
             */
            public function getReaches(SettingDescriptorInterface $setting): array
            {
                return [
                    $setting->getPath() => ScopeType::Store,
                    'test_section/general/layout_alias' => ScopeType::Store,
                ];
            }

            /**
             * @inheritDoc
             */
            public function toFieldValues(
                SettingDescriptorInterface $setting,
                mixed $value,
                ScopeIdInterface $scope,
                ScopedValuesInterface $values
            ): array {
                return [];
            }
        };
    }
}
