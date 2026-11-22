<?php
/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

declare(strict_types=1);

namespace Hryvinskyi\AdminSetupWizard\Test\Unit\Model\Page;

use Hryvinskyi\AdminSetupWizard\Api\Exception\InvalidDeclarationException;
use Hryvinskyi\AdminSetupWizard\Model\Page\Contribution;
use Hryvinskyi\AdminSetupWizard\Model\Page\Contributions;
use Hryvinskyi\AdminSetupWizard\Model\Page\FrameContribution;
use Hryvinskyi\AdminSetupWizard\Model\Page\MergedContributions;
use Hryvinskyi\AdminSetupWizard\Test\Unit\Fake\DictionaryRenderer;
use Magento\Framework\Phrase;
use Magento\Framework\Phrase\RendererInterface;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

/**
 * A contribution declared as data arrives in the source language and is translated each time it is read, so the one
 * shared object answers every request in that request's locale; its other parts come back as declared; nothing is
 * checked when it is built, and an entry that cannot be used is refused when it is read; the frame's wording is
 * translated the same way
 */
class ContributionTest extends TestCase
{
    /**
     * The phrase keys the frame's browser code asks for, a list the browser workspace owns
     */
    private const FRAME_PHRASES = __DIR__ . '/../../../_contract/frame-phrases.json';

    /**
     * The renderer phrases had before the test
     *
     * @var RendererInterface|null
     */
    private ?RendererInterface $renderer = null;

    /**
     * Remember the renderer phrases have before the test
     *
     * @return void
     */
    protected function setUp(): void
    {
        $this->renderer = Phrase::getRenderer();
    }

    /**
     * Restore the renderer phrases had before the test
     *
     * @return void
     */
    protected function tearDown(): void
    {
        if ($this->renderer !== null) {
            Phrase::setRenderer($this->renderer);
        }
    }

    /**
     * The phrases read in the locale active when they are read, through the merger too; the imports never translate
     *
     * @return void
     */
    public function testPhrasesAreTranslatedWhenRead(): void
    {
        $contribution = new Contribution(
            ['test.title' => 'Set up the test feature', 'test.counter' => 'Step %1 of %2'],
            [],
            ['@test/plugin' => 'Test_Module::js/plugin.js']
        );
        $merged = new MergedContributions(
            new Contributions(['test_wizard' => ['test' => $contribution]]),
            new FrameContribution()
        );

        Phrase::setRenderer(new DictionaryRenderer([
            'Set up the test feature' => 'Testfunktion einrichten',
            'Step %1 of %2' => 'Schritt %1 von %2',
            'Loading the setup wizard…' => 'Der Assistent wird geladen…',
        ]));
        self::assertSame(
            ['test.title' => 'Testfunktion einrichten', 'test.counter' => 'Schritt %1 von %2'],
            $contribution->getPhrases()
        );
        $german = $merged->forWizard('test_wizard')['phrases'];
        self::assertSame('Testfunktion einrichten', $german['test.title']);
        self::assertSame('Der Assistent wird geladen…', $german[FrameContribution::LOADING_PHRASE]);
        self::assertSame(['@test/plugin' => 'Test_Module::js/plugin.js'], $contribution->getImports());

        Phrase::setRenderer(new DictionaryRenderer(['Set up the test feature' => 'Configurer la fonction de test']));
        $french = $merged->forWizard('test_wizard')['phrases'];
        self::assertSame('Configurer la fonction de test', $french['test.title']);
        self::assertSame('Step %1 of %2', $french['test.counter']);
        self::assertSame('Loading the setup wizard…', $french[FrameContribution::LOADING_PHRASE]);
    }

    /**
     * Each part comes back as declared; the stylesheets in declaration order whatever their item names
     *
     * @return void
     */
    public function testPartsComeBackAsDeclared(): void
    {
        $contribution = new Contribution(
            [],
            ['test_plugin' => '@test/plugin'],
            ['@test/plugin' => 'Test_Module::js/plugin.js'],
            ['main' => 'Test_Module::css/main.css', 'extra' => 'Test_Module::css/extra.css'],
            ['test_plugin' => ['default' => ['limit' => 3]], 'other_plugin' => 'on']
        );

        self::assertSame([], $contribution->getPhrases());
        self::assertSame(['test_plugin' => '@test/plugin'], $contribution->getPlugins());
        self::assertSame(['Test_Module::css/main.css', 'Test_Module::css/extra.css'], $contribution->getStyles());
        self::assertSame(
            ['test_plugin' => ['default' => ['limit' => 3]], 'other_plugin' => 'on'],
            $contribution->getExtensionData()
        );
    }

    /**
     * A wrong entry does not stop the object being built; it is refused when its part is read
     *
     * @param Contribution $contribution
     * @param string $method
     * @param string $expected
     * @return void
     */
    #[DataProvider('unusableEntries')]
    public function testUnusableEntryIsRefusedWhenRead(
        Contribution $contribution,
        string $method,
        string $expected
    ): void {
        try {
            $contribution->{$method}();
            self::fail('The entry was read.');
        } catch (InvalidDeclarationException $refusal) {
            self::assertSame(InvalidDeclarationException::REASON_CONTRIBUTION, $refusal->getReason());
            self::assertStringContainsString($expected, $refusal->getMessage());
        }
    }

    /**
     * Entries a contribution cannot give, and the part each is read through
     *
     * @return array<string, array{Contribution, string, string}>
     */
    public static function unusableEntries(): array
    {
        return [
            'phrase that is a list' => [
                new Contribution(['test.count' => ['one' => 'x']]),
                'getPhrases',
                'The phrase "test.count" of a contribution is not text keyed by text.',
            ],
            'plug-in without an id' => [new Contribution([], ['@test/plugin']), 'getPlugins', 'The plug-in "0"'],
            'import that is a number' => [new Contribution([], [], ['@test/a' => 3]), 'getImports', 'import "@test/a"'],
            'stylesheet that is a list' => [
                new Contribution([], [], [], ['main' => ['x']]),
                'getStyles',
                'The stylesheet "main"',
            ],
            'extension data without a plug-in id' => [
                new Contribution([], [], [], [], [['limit' => 3]]),
                'getExtensionData',
                'is not keyed by a plug-in id',
            ],
            'extension data that is an object' => [
                new Contribution([], [], [], [], ['test_plugin' => new class () {
                }]),
                'getExtensionData',
                'is not JSON data',
            ],
        ];
    }

    /**
     * The frame gives exactly the phrase keys its browser code asks for, as the shared list in
     * `Test/_contract/frame-phrases.json` names them, plus the two lines the page's template prints, each with a text:
     * a key the browser stops asking for, or starts asking for, fails here until the phrase is removed or added
     *
     * @return void
     */
    public function testFrameGivesThePhrasesTheShellAsksFor(): void
    {
        $list = file_get_contents(self::FRAME_PHRASES);
        self::assertIsString($list);
        $shared = json_decode($list, true, 512, JSON_THROW_ON_ERROR);
        self::assertIsArray($shared);
        self::assertIsArray($shared['keys'] ?? null);
        $expected = array_map(static fn (mixed $key): string => is_string($key) ? $key : '', $shared['keys']);
        $expected[] = FrameContribution::LOADING_PHRASE;
        $expected[] = FrameContribution::FAILED_PHRASE;
        sort($expected);

        $phrases = (new FrameContribution())->getPhrases();
        $keys = array_keys($phrases);
        sort($keys);

        self::assertSame($expected, $keys);
        self::assertNotContains('', $phrases);
    }

    /**
     * The frame gives no plug-in and no extension data, its stylesheet and its shared modules
     *
     * @return void
     */
    public function testFrameGivesItsOwnPartsOnly(): void
    {
        $frame = new FrameContribution();

        self::assertSame([], $frame->getPlugins());
        self::assertSame([], $frame->getExtensionData());
        self::assertSame([FrameContribution::STYLESHEET], $frame->getStyles());
        self::assertSame(FrameContribution::IMPORTS, $frame->getImports());
        foreach ($frame->getPhrases() as $key => $text) {
            self::assertStringStartsWith('frame.', $key);
            self::assertNotSame('', $text, $key);
        }
    }
}
