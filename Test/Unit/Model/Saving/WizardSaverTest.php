<?php
/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

declare(strict_types=1);

namespace Hryvinskyi\AdminSetupWizard\Test\Unit\Model\Saving;

use Hryvinskyi\AdminSetupWizard\Api\BuiltInDefaultsInterface;
use Hryvinskyi\AdminSetupWizard\Api\ConfigFieldPathInterface;
use Hryvinskyi\AdminSetupWizard\Api\Data\ScopedValuesInterface;
use Hryvinskyi\AdminSetupWizard\Api\Data\ScopeIdInterface;
use Hryvinskyi\AdminSetupWizard\Api\Data\ScopeType;
use Hryvinskyi\AdminSetupWizard\Api\Data\SettingDescriptorInterface;
use Hryvinskyi\AdminSetupWizard\Api\Exception\InvalidDeclarationException;
use Hryvinskyi\AdminSetupWizard\Api\Exception\InvalidWizardRequestException;
use Hryvinskyi\AdminSetupWizard\Api\SettingFieldsInterface;
use Hryvinskyi\AdminSetupWizard\Api\SettingLocksInterface;
use Hryvinskyi\AdminSetupWizard\Api\StoredSettingsInterface;
use Hryvinskyi\AdminSetupWizard\Api\WizardSaverInterface;
use Hryvinskyi\AdminSetupWizard\Model\Saving\ChangePlanner;
use Hryvinskyi\AdminSetupWizard\Model\Saving\ConfigGroupsBuilder;
use Hryvinskyi\AdminSetupWizard\Model\Saving\WizardSaver;
use Hryvinskyi\AdminSetupWizard\Model\Setting\Fields\OnePathFields;
use Hryvinskyi\AdminSetupWizard\Model\Setting\Kind\FlagKind;
use Hryvinskyi\AdminSetupWizard\Model\Setting\Kind\SecretKind;
use Hryvinskyi\AdminSetupWizard\Model\Setting\Kind\TextKind;
use Hryvinskyi\AdminSetupWizard\Model\Setting\PatternTranslator;
use Hryvinskyi\AdminSetupWizard\Model\Setting\ScopedValuesReader;
use Hryvinskyi\AdminSetupWizard\Model\Setting\SettingDescriptors;
use Hryvinskyi\AdminSetupWizard\Model\Setting\SettingFieldsPool;
use Hryvinskyi\AdminSetupWizard\Model\Setting\SettingKinds;
use Hryvinskyi\AdminSetupWizard\Model\Wizard\WizardAccess;
use Hryvinskyi\AdminSetupWizard\Model\Wizard\WizardDefinitions;
use Hryvinskyi\AdminSetupWizard\Test\Unit\Fake\AccessFake;
use Hryvinskyi\AdminSetupWizard\Test\Unit\Fake\AuthorizationFake;
use Hryvinskyi\AdminSetupWizard\Test\Unit\Fake\PresentationFake;
use Hryvinskyi\AdminSetupWizard\Test\Unit\Fake\RecordingLogger;
use Hryvinskyi\AdminSetupWizard\Test\Unit\Fake\RecordingSectionWriter;
use Hryvinskyi\AdminSetupWizard\Test\Unit\Fake\ScopedValuesFactoryFake;
use Hryvinskyi\AdminSetupWizard\Test\Unit\Fake\ScopeIdFactoryFake;
use Hryvinskyi\AdminSetupWizard\Test\Unit\Fake\ScopeTreeFake;
use Hryvinskyi\AdminSetupWizard\Test\Unit\Fake\SettingDescriptorFactoryFake;
use Hryvinskyi\AdminSetupWizard\Test\Unit\Fake\WizardDefinitionFactoryFake;
use Magento\Framework\Exception\LocalizedException;
use Magento\Framework\Phrase;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

/**
 * The saver checks the whole request against what the server knows before it writes anything, then saves each scope's
 * changes together, one save per section, the default scope first, then websites, then store views; when a scope's
 * save fails it saves the changes one by one so only the refused one fails; a locked change is not attempted; an
 * unexpected failure is logged and reported without a message
 *
 * Wizards: `test_wizard` (every scope), `other_wizard` (the default scope alone) and `closed_wizard`, whose access rule
 * the user lacks.
 */
class WizardSaverTest extends TestCase
{
    private const ENABLED = 'test_section/general/enabled';
    private const REFERENCE = 'test_section/general/reference';
    private const LAYOUT = 'test_section/general/layout';
    private const LAYOUT_ALIAS = 'test_section/general/layout_alias';
    private const ROGUE = 'test_section/general/rogue';
    private const ACCESS_KEY = 'test_section/remote/access_key';
    private const ACCESS_KEY_FIELD = 'test_section/remote/connection/access_key';
    private const PLAIN = 'other_section/group/plain';
    private const FOREIGN = 'closed_section/group/foreign';
    private const OTHER_FLAG = 'test_section/other/flag';
    private const CLOSED_RULE = 'Magento_Backend::closed_wizard';
    private const DEFINITION = [
        'title' => 'Set up the test feature',
        'acl_resource' => 'Magento_Backend::admin',
        'menu_id' => 'Magento_Backend::stores',
        'config_section' => 'test_section',
        'close_route' => 'adminhtml/dashboard/index',
    ];

    /**
     * @var RecordingSectionWriter
     */
    private RecordingSectionWriter $writer;

    /**
     * @var RecordingLogger
     */
    private RecordingLogger $logger;

    /**
     * Start with a writer that accepts everything and nothing logged
     *
     * @return void
     */
    protected function setUp(): void
    {
        $this->writer = new RecordingSectionWriter();
        $this->logger = new RecordingLogger();
    }

    /**
     * Each scope's changes go through one save per section; scopes are saved default first, then websites, then store
     * views; a field stored under another path is posted at its place on the page; the results follow the request
     *
     * @return void
     */
    public function testOneSavePerScopeAndSectionInScopeOrder(): void
    {
        $results = $this->saver()->save('test_wizard', [
            ['scope' => 'store:1', 'key' => 'enabled', 'op' => 'set', 'value' => true],
            ['scope' => 'default', 'key' => 'reference', 'op' => 'set', 'value' => ' REF-A '],
            ['scope' => 'website:1', 'key' => 'access_key', 'op' => 'set', 'value' => 'k-1'],
            ['scope' => 'store:1', 'key' => 'reference', 'op' => 'inherit'],
            ['scope' => 'website:1', 'key' => 'enabled', 'op' => 'set', 'value' => false],
            ['scope' => 'default', 'key' => 'plain', 'op' => 'set', 'value' => 'x'],
        ]);

        self::assertSame([
            ['scope' => 'store:1', 'key' => 'enabled', 'status' => 'saved'],
            ['scope' => 'default', 'key' => 'reference', 'status' => 'saved'],
            ['scope' => 'website:1', 'key' => 'access_key', 'status' => 'saved'],
            ['scope' => 'store:1', 'key' => 'reference', 'status' => 'saved'],
            ['scope' => 'website:1', 'key' => 'enabled', 'status' => 'saved'],
            ['scope' => 'default', 'key' => 'plain', 'status' => 'saved'],
        ], $results);
        self::assertSame([
            [
                'scope' => 'default',
                'section' => 'test_section',
                'groups' => ['general' => ['fields' => ['reference' => ['value' => 'REF-A']]]],
            ],
            [
                'scope' => 'default',
                'section' => 'other_section',
                'groups' => ['group' => ['fields' => ['plain' => ['value' => 'x']]]],
            ],
            [
                'scope' => 'website:1',
                'section' => 'test_section',
                'groups' => [
                    'remote' => ['groups' => ['connection' => ['fields' => ['access_key' => ['value' => 'k-1']]]]],
                    'general' => ['fields' => ['enabled' => ['value' => '0']]],
                ],
            ],
            [
                'scope' => 'store:1',
                'section' => 'test_section',
                'groups' => ['general' => ['fields' => [
                    'enabled' => ['value' => '1'],
                    'reference' => ['inherit' => 1],
                ]]],
            ],
        ], $this->writer->attempts);
    }

    /**
     * When a field's own save rule refuses its value, the scope's other changes still land and the refused one
     * carries the rule's own words
     *
     * @return void
     */
    public function testRefusedFieldFailsAloneAndItsNeighboursAreSaved(): void
    {
        $this->writer = new RecordingSectionWriter([
            self::REFERENCE => new LocalizedException(new Phrase('"%1" is not a known reference.', ['REF-BAD'])),
        ]);

        $results = $this->saver()->save('test_wizard', [
            ['scope' => 'website:1', 'key' => 'enabled', 'op' => 'set', 'value' => true],
            ['scope' => 'website:1', 'key' => 'reference', 'op' => 'set', 'value' => 'REF-BAD'],
            ['scope' => 'website:1', 'key' => 'access_key', 'op' => 'set', 'value' => 'k-1'],
        ]);

        self::assertSame([
            ['scope' => 'website:1', 'key' => 'enabled', 'status' => 'saved'],
            [
                'scope' => 'website:1',
                'key' => 'reference',
                'status' => 'failed',
                'reason' => 'refused',
                'message' => '"REF-BAD" is not a known reference.',
            ],
            ['scope' => 'website:1', 'key' => 'access_key', 'status' => 'saved'],
        ], $results);
        self::assertCount(4, $this->writer->attempts, 'One save together, then one per change');
        self::assertSame(
            [
                ['general' => ['fields' => ['enabled' => ['value' => '1']]]],
                ['remote' => ['groups' => ['connection' => ['fields' => ['access_key' => ['value' => 'k-1']]]]]],
            ],
            array_column($this->writer->writes, 'groups')
        );
        self::assertSame([], $this->logger->records);
    }

    /**
     * An unexpected failure is logged with the scope and the setting and reported without a message, never in its
     * own words; the value never reaches the log; a single change is saved once
     *
     * @return void
     */
    public function testUnexpectedFailureIsLoggedAndCarriesNoMessage(): void
    {
        $failure = new \RuntimeException('Deadlock on the configuration table');
        $this->writer = new RecordingSectionWriter([self::ACCESS_KEY_FIELD => $failure]);

        $results = $this->saver()->save('test_wizard', [
            ['scope' => 'website:2', 'key' => 'access_key', 'op' => 'set', 'value' => 'very-secret'],
        ]);

        self::assertSame(
            [['scope' => 'website:2', 'key' => 'access_key', 'status' => 'failed', 'reason' => 'error']],
            $results
        );
        self::assertCount(1, $this->writer->attempts);
        self::assertCount(1, $this->logger->records);
        self::assertSame('website:2', $this->logger->records[0]['context']['scope'] ?? null);
        self::assertSame('access_key', $this->logger->records[0]['context']['key'] ?? null);
        self::assertSame($failure, $this->logger->records[0]['context']['exception'] ?? null);
        self::assertStringNotContainsString('very-secret', (string) json_encode($this->logger->records));
    }

    /**
     * A scope whose save fails for an unexpected reason is logged once for the scope, then saved change by change
     *
     * @return void
     */
    public function testUnexpectedScopeFailureFallsBackToOneByOne(): void
    {
        $this->writer = new RecordingSectionWriter([self::ACCESS_KEY_FIELD => new \RuntimeException('x')]);

        $results = $this->saver()->save('test_wizard', [
            ['scope' => 'website:1', 'key' => 'access_key', 'op' => 'set', 'value' => 'k-1'],
            ['scope' => 'website:1', 'key' => 'enabled', 'op' => 'set', 'value' => true],
        ]);

        self::assertSame(['failed', 'saved'], array_column($results, 'status'));
        self::assertCount(2, $this->logger->records, 'The scope and the change');
    }

    /**
     * A change at a scope fixed for its setting fails as locked and is not attempted; the scope's other changes are
     * saved
     *
     * @return void
     */
    public function testLockedChangeAmongSavableOnesIsNotAttempted(): void
    {
        $results = $this->saver()->save('test_wizard', [
            ['scope' => 'website:2', 'key' => 'reference', 'op' => 'set', 'value' => 'REF-B'],
            ['scope' => 'website:2', 'key' => 'enabled', 'op' => 'set', 'value' => true],
        ]);

        self::assertSame([
            ['scope' => 'website:2', 'key' => 'reference', 'status' => 'failed', 'reason' => 'locked'],
            ['scope' => 'website:2', 'key' => 'enabled', 'status' => 'saved'],
        ], $results);
        self::assertSame(
            [['general' => ['fields' => ['enabled' => ['value' => '1']]]]],
            array_column($this->writer->attempts, 'groups')
        );
    }

    /**
     * Inheriting a setting stored under two paths removes both; setting it writes both
     *
     * @return void
     */
    public function testSettingStoredUnderTwoPathsPostsBoth(): void
    {
        $this->saver()->save('test_wizard', [
            ['scope' => 'store:1', 'key' => 'layout', 'op' => 'set', 'value' => 'wide'],
            ['scope' => 'store:2', 'key' => 'layout', 'op' => 'inherit'],
        ]);

        self::assertSame([
            ['general' => ['fields' => ['layout' => ['value' => 'wide'], 'layout_alias' => ['value' => 'wide']]]],
            ['general' => ['fields' => ['layout' => ['inherit' => 1], 'layout_alias' => ['inherit' => 1]]]],
        ], array_column($this->writer->attempts, 'groups'));
    }

    /**
     * A request refused whole names the reason, and nothing is written, not even its valid changes
     *
     * @param list<mixed> $changes
     * @param string $reason
     * @return void
     */
    #[DataProvider('invalidRequests')]
    public function testInvalidRequestWritesNothing(array $changes, string $reason): void
    {
        $valid = ['scope' => 'default', 'key' => 'enabled', 'op' => 'set', 'value' => true];
        try {
            $this->saver()->save('test_wizard', [$valid, ...$changes]);
            self::fail('The request was accepted.');
        } catch (InvalidWizardRequestException $refusal) {
            self::assertSame($reason, $refusal->getReason());
        }

        self::assertSame([], $this->writer->attempts);
    }

    /**
     * @return array<string, array{list<mixed>, string}>
     */
    public static function invalidRequests(): array
    {
        return [
            'not a change' => [['default'], 'change'],
            'no scope' => [[['key' => 'enabled', 'op' => 'inherit']], 'change'],
            'scope not text' => [[['scope' => 1, 'key' => 'enabled', 'op' => 'inherit']], 'change'],
            'no key' => [[['scope' => 'store:1', 'op' => 'inherit']], 'change'],
            'no operation' => [[['scope' => 'store:1', 'key' => 'enabled', 'value' => true]], 'change'],
            'unknown operation' => [[['scope' => 'store:1', 'key' => 'enabled', 'op' => 'delete']], 'change'],
            'set without a value' => [[['scope' => 'store:1', 'key' => 'enabled', 'op' => 'set']], 'change'],
            'unknown scope' => [[['scope' => 'store:99', 'key' => 'enabled', 'op' => 'inherit']], 'unknown_scope'],
            'malformed scope' => [[['scope' => 'stores:1', 'key' => 'enabled', 'op' => 'inherit']], 'unknown_scope'],
            'unknown setting' => [[['scope' => 'store:1', 'key' => 'nothing', 'op' => 'inherit']], 'unknown_setting'],
            'the other wizard\'s setting' => [
                [['scope' => 'default', 'key' => 'other_flag', 'op' => 'set', 'value' => true]],
                'unknown_setting',
            ],
            'scope below the setting\'s reach' => [
                [['scope' => 'store:1', 'key' => 'access_key', 'op' => 'set', 'value' => 'k']],
                'out_of_reach',
            ],
            'inherit at the default scope' => [
                [['scope' => 'default', 'key' => 'reference', 'op' => 'inherit']],
                'inherit_at_default',
            ],
            'value of the wrong kind' => [
                [['scope' => 'store:1', 'key' => 'enabled', 'op' => 'set', 'value' => 'yes']],
                'invalid_value',
            ],
            'text that does not match its pattern' => [
                [['scope' => 'store:1', 'key' => 'reference', 'op' => 'set', 'value' => 'UA-1']],
                'invalid_value',
            ],
            'same setting twice at a scope' => [
                [['scope' => 'default', 'key' => 'enabled', 'op' => 'set', 'value' => false]],
                'duplicate_change',
            ],
            'setting the user may not change' => [
                [['scope' => 'default', 'key' => 'foreign', 'op' => 'set', 'value' => 'x']],
                'not_allowed',
            ],
            'inherit of a setting the user may not change' => [
                [['scope' => 'store:1', 'key' => 'foreign', 'op' => 'inherit']],
                'not_allowed',
            ],
        ];
    }

    /**
     * A wizard nobody declared, or one whose access rule the user lacks, refuses the request with its reason
     *
     * @return void
     */
    public function testUnknownOrClosedWizardIsRefused(): void
    {
        $reasons = [];
        foreach (['missing_wizard', 'closed_wizard'] as $wizardId) {
            try {
                $this->saver()->save($wizardId, [['scope' => 'default', 'key' => 'enabled', 'op' => 'inherit']]);
            } catch (InvalidWizardRequestException $refusal) {
                $reasons[] = $refusal->getReason();
            }
        }

        self::assertSame(['unknown_wizard', 'not_allowed'], $reasons);
        self::assertSame([], $this->writer->attempts);
    }

    /**
     * Each wizard saves only its own settings, at the scopes its own reach offers
     *
     * @return void
     */
    public function testEachWizardSavesOnlyItsOwnSettingsWithinItsReach(): void
    {
        $saved = $this->saver()->save('other_wizard', [
            ['scope' => 'default', 'key' => 'other_flag', 'op' => 'set', 'value' => true],
        ]);
        self::assertSame([['scope' => 'default', 'key' => 'other_flag', 'status' => 'saved']], $saved);

        $refusals = [];
        foreach ([['website:1', 'other_flag'], ['default', 'reference']] as [$scope, $key]) {
            try {
                $change = ['scope' => $scope, 'key' => $key, 'op' => 'set', 'value' => true];
                $this->saver()->save('other_wizard', [$change]);
            } catch (InvalidWizardRequestException $refusal) {
                $refusals[] = $refusal->getReason();
            }
        }
        self::assertSame(['out_of_reach', 'unknown_setting'], $refusals);
        self::assertCount(1, $this->writer->attempts);
    }

    /**
     * A field handler that gives a value for a path its setting is not stored under is a declaration fault: the access
     * and lock checks never saw that path, so nothing is written
     *
     * @return void
     */
    public function testHandlerCannotPostAPathTheSettingIsNotStoredUnder(): void
    {
        try {
            $change = ['scope' => 'default', 'key' => 'rogue', 'op' => 'set', 'value' => 'x'];
            $this->saver()->save('test_wizard', [$change]);
            self::fail('A value for a path the setting is not stored under was saved.');
        } catch (InvalidDeclarationException $refusal) {
            self::assertSame(InvalidDeclarationException::REASON_FIELD_VALUES, $refusal->getReason());
            self::assertStringContainsString('"rogue" of the wizard "test_wizard"', $refusal->getMessage());
        }

        self::assertSame([], $this->writer->attempts);
    }

    /**
     * An empty request writes nothing and reports nothing
     *
     * @return void
     */
    public function testEmptyRequestWritesNothing(): void
    {
        self::assertSame([], $this->saver()->save('test_wizard', []));
        self::assertSame([], $this->writer->attempts);
    }

    /**
     * Build the saver over the real registries, kinds, planner and groups builder, writing to the recording writer
     *
     * @return WizardSaverInterface
     */
    private function saver(): WizardSaverInterface
    {
        $presentation = $this->presentation();
        $kinds = new SettingKinds(['flag' => new FlagKind(), 'text' => new TextKind(), 'secret' => new SecretKind()]);
        $definitions = new WizardDefinitions(new WizardDefinitionFactoryFake(), [
            'test_wizard' => self::DEFINITION,
            'other_wizard' => self::DEFINITION + ['reach' => 'default'],
            'closed_wizard' => ['acl_resource' => self::CLOSED_RULE] + self::DEFINITION,
        ]);
        $descriptors = new SettingDescriptors(
            new SettingDescriptorFactoryFake(),
            $kinds,
            new PatternTranslator(),
            $this->declarations()
        );

        return new WizardSaver(
            new ChangePlanner(
                $definitions,
                new WizardAccess($definitions, new AuthorizationFake([self::CLOSED_RULE])),
                $descriptors,
                new SettingFieldsPool(new OnePathFields($kinds, $presentation), ['test_wizard' => [
                    'layout' => $this->twoPathHandler(),
                    'rogue' => $this->rogueHandler(),
                ]]),
                new AccessFake([self::FOREIGN]),
                new ScopedValuesReader(
                    new ScopeTreeFake($this->scopes()),
                    $this->storedSettings(),
                    $this->builtInDefaults(),
                    $this->locks(),
                    new ScopedValuesFactoryFake()
                ),
                new ScopeIdFactoryFake(),
                $this->fieldPath()
            ),
            new ConfigGroupsBuilder(),
            $this->writer,
            $this->logger
        );
    }

    /**
     * The settings each wizard declares
     *
     * @return array<string, array<string, array<string, string>>>
     */
    private function declarations(): array
    {
        $text = static fn (string $path): array => ['path' => $path, 'kind' => 'text', 'step' => 'basics'];

        return [
            'test_wizard' => [
                'enabled' => ['path' => self::ENABLED, 'kind' => 'flag', 'step' => 'basics'],
                'reference' => $text(self::REFERENCE) + ['pattern' => '/^REF-[A-Z0-9]+$/D'],
                'layout' => $text(self::LAYOUT),
                'rogue' => $text(self::ROGUE),
                'access_key' => ['path' => self::ACCESS_KEY, 'kind' => 'secret', 'step' => 'connection'],
                'plain' => $text(self::PLAIN),
                'foreign' => $text(self::FOREIGN),
            ],
            'other_wizard' => [
                'other_flag' => ['path' => self::OTHER_FLAG, 'kind' => 'flag', 'step' => 'basics'],
            ],
            'closed_wizard' => [
                'enabled' => ['path' => self::ENABLED, 'kind' => 'flag', 'step' => 'basics'],
            ],
        ];
    }

    /**
     * Fields for every declared path: every one reaches store views but the website-only access key
     *
     * @return PresentationFake
     */
    private function presentation(): PresentationFake
    {
        $fields = [];
        foreach ([
            self::ENABLED,
            self::REFERENCE,
            self::LAYOUT,
            self::LAYOUT_ALIAS,
            self::ROGUE,
            self::PLAIN,
            self::FOREIGN,
            self::OTHER_FLAG,
        ] as $path) {
            $fields[$path] = PresentationFake::field('Label of ' . $path);
        }
        $fields[self::ACCESS_KEY] = PresentationFake::field('Access key', ScopeType::Website);

        return new PresentationFake($fields);
    }

    /**
     * Two websites, the first with two store views, the second with one
     *
     * @return list<array{id: string, type: 'default'|'website'|'store', name: string, code: string,
     *     parent: string|null}>
     */
    private function scopes(): array
    {
        return [
            ['id' => 'default', 'type' => 'default', 'name' => 'Default Config', 'code' => '', 'parent' => null],
            ['id' => 'website:1', 'type' => 'website', 'name' => 'Main', 'code' => 'base', 'parent' => 'default'],
            ['id' => 'store:1', 'type' => 'store', 'name' => 'One', 'code' => 'one', 'parent' => 'website:1'],
            ['id' => 'store:2', 'type' => 'store', 'name' => 'Two', 'code' => 'two', 'parent' => 'website:1'],
            ['id' => 'website:2', 'type' => 'website', 'name' => 'Trade', 'code' => 'trade', 'parent' => 'default'],
            ['id' => 'store:3', 'type' => 'store', 'name' => 'Three', 'code' => 'three', 'parent' => 'website:2'],
        ];
    }

    /**
     * A reference stored at the default scope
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
                return array_intersect_key(
                    ['test_section/general/reference' => ['default' => 'REF-DEF']],
                    array_flip($paths)
                );
            }
        };
    }

    /**
     * Nothing is shipped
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
                return array_fill_keys($paths, null);
            }
        };
    }

    /**
     * The reference is fixed at the second website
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
                $lock = ['message' => 'Fixed by the deployment configuration.', 'value' => 'REF-ENV'];

                return in_array('test_section/general/reference', $paths, true)
                    ? ['test_section/general/reference' => ['website:2' => $lock]]
                    : [];
            }
        };
    }

    /**
     * Fields sit where they are stored, except the access key, nested in a group of another name
     *
     * @return ConfigFieldPathInterface
     */
    private function fieldPath(): ConfigFieldPathInterface
    {
        return new class implements ConfigFieldPathInterface {
            /**
             * @inheritDoc
             */
            public function locate(string $configPath): string
            {
                return $configPath === 'test_section/remote/access_key'
                    ? 'test_section/remote/connection/access_key'
                    : $configPath;
            }
        };
    }

    /**
     * A handler that stores a text setting under its own path and a second one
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
                $text = is_string($value) ? $value : '';

                return [$setting->getPath() => $text, 'test_section/general/layout_alias' => $text];
            }
        };
    }

    /**
     * A handler that claims one path and gives a value for another
     *
     * @return SettingFieldsInterface
     */
    private function rogueHandler(): SettingFieldsInterface
    {
        return new class implements SettingFieldsInterface {
            /**
             * @inheritDoc
             */
            public function getReaches(SettingDescriptorInterface $setting): array
            {
                return [$setting->getPath() => ScopeType::Store];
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
                return ['test_section/general/elsewhere' => 'x'];
            }
        };
    }
}
