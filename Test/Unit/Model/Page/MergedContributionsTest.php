<?php
/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

declare(strict_types=1);

namespace Hryvinskyi\AdminSetupWizard\Test\Unit\Model\Page;

use Hryvinskyi\AdminSetupWizard\Api\Exception\InvalidDeclarationException;
use Hryvinskyi\AdminSetupWizard\Api\WizardContributionInterface;
use Hryvinskyi\AdminSetupWizard\Model\Page\Contribution;
use Hryvinskyi\AdminSetupWizard\Model\Page\Contributions;
use Hryvinskyi\AdminSetupWizard\Model\Page\FrameContribution;
use Hryvinskyi\AdminSetupWizard\Model\Page\MergedContributions;
use Hryvinskyi\AdminSetupWizard\Test\Unit\Fake\ContributionFake;
use Hryvinskyi\AdminUi\Api\Page\IslandPageInterface;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

/**
 * A wizard's page is given the frame's own part first, then its own contributions in registration order and nothing
 * of another wizard's; contributions add up and never replace one another, a clash or an entry that cannot be used is
 * a fault of that wizard alone, naming it, the kind and the key
 */
class MergedContributionsTest extends TestCase
{
    private const PLUGIN_IMPORT = ['@test/plugin' => 'Test_Module::js/plugin.js'];

    /**
     * The frame's parts come first, then each contribution's, in registration order
     *
     * @return void
     */
    public function testFrameFirstThenContributionsInOrder(): void
    {
        $merged = $this->merged([
            'test_wizard' => [
                'first' => new ContributionFake(
                    ['test.title' => 'Test'],
                    ['test_plugin' => '@test/plugin'],
                    self::PLUGIN_IMPORT,
                    ['Test_Module::css/plugin.css'],
                    ['test_plugin' => ['default' => ['limit' => 3]]]
                ),
                'second' => new ContributionFake(
                    ['test.other' => 'Other'],
                    ['other_plugin' => '@test/other'],
                    ['@test/other' => 'Test_Module::js/other.mjs'],
                    ['Test_Module::css/other.css']
                ),
            ],
        ])->forWizard('test_wizard');

        self::assertSame(
            ['frame.loading' => 'Loading', 'frame.failed' => 'Failed', 'test.title' => 'Test', 'test.other' => 'Other'],
            $merged['phrases']
        );
        self::assertSame(
            [['id' => 'test_plugin', 'module' => '@test/plugin'], ['id' => 'other_plugin', 'module' => '@test/other']],
            $merged['plugins']
        );
        self::assertSame(
            [
                '@test/frame' => 'Frame_Module::js/frame.js',
                '@test/plugin' => 'Test_Module::js/plugin.js',
                '@test/other' => 'Test_Module::js/other.mjs',
            ],
            $merged['imports']
        );
        self::assertSame(
            ['Frame_Module::css/frame.css', 'Test_Module::css/plugin.css', 'Test_Module::css/other.css'],
            $merged['styles']
        );
        self::assertSame(['test_plugin' => ['default' => ['limit' => 3]]], $merged['extensions']);
    }

    /**
     * Each wizard sees its own contributions and the frame's parts, never another wizard's
     *
     * @return void
     */
    public function testTwoWizardsSeeOnlyTheirOwn(): void
    {
        $contributions = $this->merged([
            'test_wizard' => ['test' => new ContributionFake(['test.title' => 'Test'])],
            'other_wizard' => [
                'other' => new ContributionFake(
                    ['other.title' => 'Other'],
                    ['other_plugin' => '@test/plugin'],
                    self::PLUGIN_IMPORT
                ),
            ],
        ]);

        $test = $contributions->forWizard('test_wizard');
        $other = $contributions->forWizard('other_wizard');

        self::assertSame(['frame.loading', 'frame.failed', 'test.title'], array_keys($test['phrases']));
        self::assertSame([], $test['plugins']);
        self::assertSame(['frame.loading', 'frame.failed', 'other.title'], array_keys($other['phrases']));
        self::assertSame([['id' => 'other_plugin', 'module' => '@test/plugin']], $other['plugins']);
        self::assertArrayNotHasKey('@test/plugin', $test['imports']);
    }

    /**
     * A wizard nobody contributes to still gets the frame's phrases, imports and stylesheet; so does every wizard
     * with the real frame
     *
     * @return void
     */
    public function testFramePartsAreInEveryWizardsPage(): void
    {
        $bare = $this->merged([])->forWizard('lonely_wizard');
        self::assertSame(['frame.loading' => 'Loading', 'frame.failed' => 'Failed'], $bare['phrases']);
        self::assertSame(['@test/frame' => 'Frame_Module::js/frame.js'], $bare['imports']);
        self::assertSame(['Frame_Module::css/frame.css'], $bare['styles']);
        self::assertEquals([], $bare['extensions']);

        $frame = new FrameContribution();
        $contributions = new MergedContributions(
            new Contributions(['test_wizard' => ['test' => new ContributionFake(['test.title' => 'Test'])]]),
            $frame
        );
        foreach (['test_wizard', 'other_wizard'] as $wizardId) {
            $merged = $contributions->forWizard($wizardId);
            self::assertSame($frame->getImports(), array_intersect_key($merged['imports'], $frame->getImports()));
            self::assertSame(FrameContribution::STYLESHEET, $merged['styles'][0]);
            foreach ([FrameContribution::LOADING_PHRASE, FrameContribution::FAILED_PHRASE] as $key) {
                self::assertNotSame('', $merged['phrases'][$key] ?? '', $wizardId . ' ' . $key);
            }
        }
        self::assertSame(
            ['@hryvinskyi/admin-setup-wizard'],
            array_values(array_filter(
                array_keys($frame->getImports()),
                static fn (string $specifier): bool => str_starts_with($specifier, '@hryvinskyi/')
            ))
        );
    }

    /**
     * An import of a specifier the admin UI kit resolves on every page is that wizard's fault, naming the wizard, the
     * specifier and the contribution, and the other wizard still answers
     *
     * @param string $specifier
     * @return void
     */
    #[DataProvider('kitSpecifiers')]
    public function testImportOfAKitSpecifierIsTheWizardsFault(string $specifier): void
    {
        $contributions = $this->merged([
            'test_wizard' => ['test' => new ContributionFake([], [], [$specifier => 'Test_Module::js/own-copy.js'])],
            'other_wizard' => ['other' => new ContributionFake(['other.title' => 'Other'])],
        ]);

        try {
            $contributions->forWizard('test_wizard');
            self::fail(sprintf('The kit specifier "%s" was imported.', $specifier));
        } catch (InvalidDeclarationException $fault) {
            self::assertSame(InvalidDeclarationException::REASON_CONTRIBUTION, $fault->getReason());
            self::assertStringContainsString('"test_wizard"', $fault->getMessage());
            self::assertStringContainsString(sprintf('"%s"', $specifier), $fault->getMessage());
            self::assertStringContainsString('the contribution "test"', $fault->getMessage());
        }
        self::assertSame('Other', $contributions->forWizard('other_wizard')['phrases']['other.title']);
    }

    /**
     * Every specifier the admin UI kit resolves itself
     *
     * @return array<string, array{string}>
     */
    public static function kitSpecifiers(): array
    {
        $specifiers = [];
        foreach (array_keys(IslandPageInterface::KIT_IMPORTS) as $specifier) {
            $specifiers[$specifier] = [$specifier];
        }

        return $specifiers;
    }

    /**
     * The same value given twice is merged into one: a shared import, a phrase, a plug-in, its data and a stylesheet
     *
     * @return void
     */
    public function testSameValueTwiceIsMerged(): void
    {
        $twice = new ContributionFake(
            ['test.title' => 'Test'],
            ['test_plugin' => '@test/plugin'],
            self::PLUGIN_IMPORT + ['@test/frame' => 'Frame_Module::js/frame.js'],
            ['Test_Module::css/plugin.css'],
            ['test_plugin' => ['ratio' => 1.5, 'empty' => new \stdClass()]]
        );

        $merged = $this->merged(['test_wizard' => ['a' => $twice, 'b' => $twice]])->forWizard('test_wizard');

        self::assertSame([['id' => 'test_plugin', 'module' => '@test/plugin']], $merged['plugins']);
        self::assertSame(['Frame_Module::css/frame.css', 'Test_Module::css/plugin.css'], $merged['styles']);
        self::assertSame('Test', $merged['phrases']['test.title']);
        self::assertSame(['test_plugin'], array_keys($merged['extensions']));
    }

    /**
     * A key given different values is that wizard's fault, naming the wizard, the kind and the key, and the other
     * wizard still answers
     *
     * @param WizardContributionInterface $first
     * @param WizardContributionInterface $second
     * @param string $kind
     * @param string $key
     * @return void
     */
    #[DataProvider('clashes')]
    public function testClashIsTheWizardsFaultAlone(
        WizardContributionInterface $first,
        WizardContributionInterface $second,
        string $kind,
        string $key
    ): void {
        $contributions = $this->merged([
            'test_wizard' => ['first' => $first, 'second' => $second],
            'other_wizard' => ['other' => new ContributionFake(['other.title' => 'Other'])],
        ]);

        try {
            $contributions->forWizard('test_wizard');
            self::fail(sprintf('The clashing %s "%s" was merged.', $kind, $key));
        } catch (InvalidDeclarationException $clash) {
            self::assertSame(InvalidDeclarationException::REASON_CONTRIBUTION_CLASH, $clash->getReason());
            self::assertStringContainsString('"test_wizard"', $clash->getMessage());
            self::assertStringContainsString(sprintf('%s "%s"', $kind, $key), $clash->getMessage());
        }
        self::assertSame('Other', $contributions->forWizard('other_wizard')['phrases']['other.title']);
    }

    /**
     * Two contributions giving one key different values
     *
     * @return array<string, array{WizardContributionInterface, WizardContributionInterface, string, string}>
     */
    public static function clashes(): array
    {
        return [
            'phrase' => [
                new ContributionFake(['test.close' => 'Close']),
                new ContributionFake(['test.close' => 'Shut']),
                'phrase',
                'test.close',
            ],
            'plug-in' => [
                new ContributionFake([], ['test_plugin' => '@test/plugin'], self::PLUGIN_IMPORT),
                new ContributionFake([], ['test_plugin' => '@test/other'], ['@test/other' => 'Test_Module::js/o.js']),
                'plug-in',
                'test_plugin',
            ],
            'import' => [
                new ContributionFake([], [], self::PLUGIN_IMPORT),
                new ContributionFake([], [], ['@test/plugin' => 'Other_Module::js/plugin.js']),
                'import',
                '@test/plugin',
            ],
            'the frame\'s import' => [
                new ContributionFake([], [], ['@test/frame' => 'Other_Module::js/frame.js']),
                new ContributionFake(),
                'import',
                '@test/frame',
            ],
            'extension data' => [
                new ContributionFake([], [], [], [], ['test_plugin' => ['limit' => 3]]),
                new ContributionFake([], [], [], [], ['test_plugin' => ['limit' => 4]]),
                'extension data',
                'test_plugin',
            ],
        ];
    }

    /**
     * Extension data that is not plain JSON data is refused, naming the wizard and the plug-in
     *
     * @param array<string, mixed> $data
     * @return void
     */
    #[DataProvider('notJsonData')]
    public function testExtensionDataThatIsNotJsonDataIsRefused(array $data): void
    {
        /** @var array<string, array<mixed>|\stdClass|string|int|float|bool|null> $data */
        $contribution = new ContributionFake([], [], [], [], $data);

        $this->expectException(InvalidDeclarationException::class);
        $this->expectExceptionMessageMatches('/wizard "test_wizard".*plug-in "test_plugin".*plain JSON data/');

        $this->merged(['test_wizard' => ['test' => $contribution]])->forWizard('test_wizard');
    }

    /**
     * Data JSON cannot carry, or must not: an object, a number JSON cannot write, text that is not UTF-8
     *
     * @return array<string, array{array<string, mixed>}>
     */
    public static function notJsonData(): array
    {
        $filled = new \stdClass();
        $filled->secret = 'x';

        return [
            'an object inside' => [['test_plugin' => ['handle' => new class () {
            }]]],
            'an object with properties' => [['test_plugin' => $filled]],
            'not a number' => [['test_plugin' => ['ratio' => NAN]]],
            'infinity' => [['test_plugin' => [[INF]]]],
            'not UTF-8' => [['test_plugin' => ['name' => "\xB1\x31"]]],
        ];
    }

    /**
     * An entry of the wrong form is refused, naming the wizard, the contribution, the kind and the entry
     *
     * @param WizardContributionInterface $contribution
     * @param string $expected
     * @return void
     */
    #[DataProvider('malformedEntries')]
    public function testMalformedEntryIsRefused(WizardContributionInterface $contribution, string $expected): void
    {
        try {
            $this->merged(['test_wizard' => ['test' => $contribution]])->forWizard('test_wizard');
            self::fail('The entry was merged.');
        } catch (InvalidDeclarationException $fault) {
            self::assertSame(InvalidDeclarationException::REASON_CONTRIBUTION, $fault->getReason());
            self::assertStringContainsString('"test_wizard"', $fault->getMessage());
            self::assertStringContainsString('the contribution "test"', $fault->getMessage());
            self::assertStringContainsString($expected, $fault->getMessage());
        }
    }

    /**
     * Entries the merger cannot use
     *
     * @return array<string, array{WizardContributionInterface, string}>
     */
    public static function malformedEntries(): array
    {
        return [
            'phrase key' => [new ContributionFake(['Test Title!' => 'x']), 'phrase key "Test Title!"'],
            'plug-in id' => [
                new ContributionFake([], ['Test-Plugin' => '@test/plugin'], self::PLUGIN_IMPORT),
                'plug-in key "Test-Plugin"',
            ],
            'relative plug-in module' => [
                new ContributionFake([], ['test_plugin' => './plugin.js']),
                'plug-in value "./plugin.js"',
            ],
            'address as specifier' => [
                new ContributionFake([], [], ['https://cdn.test/a.js' => 'Test_Module::js/a.js']),
                'import key "https://cdn.test/a.js"',
            ],
            'import of a stylesheet' => [
                new ContributionFake([], [], ['@test/a' => 'Test_Module::css/a.css']),
                'import value "Test_Module::css/a.css"',
            ],
            'import leaving the module' => [
                new ContributionFake([], [], ['@test/a' => 'Test_Module::../a.js']),
                'import value "Test_Module::../a.js"',
            ],
            'stylesheet' => [new ContributionFake([], [], [], ['Test_Module::js/a.js']), 'stylesheet file id'],
            'extension data id' => [
                new ContributionFake([], [], [], [], ['Test Plugin' => []]),
                'extension data key "Test Plugin"',
            ],
        ];
    }

    /**
     * A plug-in no contribution imports could never load: that is the wizard's fault
     *
     * @return void
     */
    public function testPluginThatIsNotImportedIsRefused(): void
    {
        $contribution = new ContributionFake([], ['test_plugin' => '@test/missing']);

        $this->expectException(InvalidDeclarationException::class);
        $this->expectExceptionMessage(
            'The plug-in "test_plugin" of the wizard "test_wizard" is loaded as "@test/missing", which no contribution'
        );

        $this->merged(['test_wizard' => ['test' => $contribution]])->forWizard('test_wizard');
    }

    /**
     * A registration that is not a contribution fails its wizard alone, naming the wizard and the item
     *
     * @return void
     */
    public function testRegistrationThatIsNotAContributionFailsItsWizardAlone(): void
    {
        $contributions = $this->merged([
            'test_wizard' => ['broken' => new \stdClass()],
            'odd_wizard' => 'not a list',
            'other_wizard' => ['other' => new ContributionFake(['other.title' => 'Other'])],
        ]);

        foreach (['test_wizard' => '"broken"', 'odd_wizard' => 'array'] as $wizardId => $expected) {
            try {
                $contributions->forWizard($wizardId);
                self::fail(sprintf('The contributions of "%s" were used.', $wizardId));
            } catch (InvalidDeclarationException $fault) {
                self::assertSame(InvalidDeclarationException::REASON_CONTRIBUTION, $fault->getReason());
                self::assertStringContainsString(sprintf('"%s"', $wizardId), $fault->getMessage());
                self::assertStringContainsString($expected, $fault->getMessage());
            }
        }
        self::assertArrayHasKey('other.title', $contributions->forWizard('other_wizard')['phrases']);
    }

    /**
     * A contribution whose own declaration cannot be read fails with the wizard and the contribution named
     *
     * @return void
     */
    public function testContributionsOwnFaultNamesTheWizardAndTheContribution(): void
    {
        $broken = new Contribution([3 => 'text']);

        $this->expectException(InvalidDeclarationException::class);
        $this->expectExceptionMessage('The wizard "test_wizard" cannot use the contribution "broken": The phrase "3"');

        $this->merged(['test_wizard' => ['broken' => $broken]])->forWizard('test_wizard');
    }

    /**
     * Build the merger over the registrations given and a small frame
     *
     * @param array<mixed> $registrations
     * @return MergedContributions
     */
    private function merged(array $registrations): MergedContributions
    {
        return new MergedContributions(
            new Contributions($registrations),
            new ContributionFake(
                ['frame.loading' => 'Loading', 'frame.failed' => 'Failed'],
                [],
                ['@test/frame' => 'Frame_Module::js/frame.js'],
                ['Frame_Module::css/frame.css']
            )
        );
    }
}
