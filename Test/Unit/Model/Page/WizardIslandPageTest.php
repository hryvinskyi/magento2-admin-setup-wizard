<?php
/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

declare(strict_types=1);

namespace Hryvinskyi\AdminSetupWizard\Test\Unit\Model\Page;

use Hryvinskyi\AdminSetupWizard\Api\Exception\InvalidDeclarationException;
use Hryvinskyi\AdminSetupWizard\Model\Page\WizardIsland;
use Hryvinskyi\AdminSetupWizard\Test\Unit\Fake\ContractPage;
use Hryvinskyi\AdminSetupWizard\Test\Unit\Fake\ContributionFake;
use Hryvinskyi\AdminSetupWizard\Test\Unit\Fake\EscaperFake;
use Hryvinskyi\AdminSetupWizard\Test\Unit\Fake\LocaleFake;
use Hryvinskyi\AdminSetupWizard\Test\Unit\Fake\PrintedTags;
use Hryvinskyi\AdminSetupWizard\Test\Unit\Fake\StaticAssets;
use Hryvinskyi\AdminUi\Api\Page\IslandPageInterface;
use Hryvinskyi\AdminUi\Model\Page\ImportMapBuilder;
use Hryvinskyi\AdminUi\Model\Page\KitPhrases;
use Hryvinskyi\AdminUi\Model\Page\ModuleScript;
use Hryvinskyi\AdminUi\ViewModel\IslandPage;
use Magento\Backend\Block\Template;
use Magento\Framework\Escaper;
use Magento\Framework\Serialize\Serializer\JsonHexTag;
use PHPUnit\Framework\TestCase;

/**
 * A wizard's page as the admin page host prints it: the host's island template, rendered with the host's page over
 * a renderer that prints each tag as asked and a static repository, opened with the island of the contract's fixture
 * wizard
 *
 * The markup is the shared contract (`Test/_contract/wizard-page.html`) the browser's tests start from, byte for byte:
 * the frame's and the plug-in's stylesheets, the root `hui admin-setup-wizard` with the frame's two lines, the
 * island's document whose page part is `Test/_contract/page-config.json`, then the import map (the kit's four
 * specifiers, the SDK, the plug-in) and the frame's entry module. The kit's part of the document is the kit's own
 * wording, held to the kit's phrase service rather than to the copy in the contract, so a phrase the kit adds does
 * not fail the wizard's page.
 */
class WizardIslandPageTest extends TestCase
{
    private const MARKUP = __DIR__ . '/../../../_contract/wizard-page.html';
    private const PAGE_CONFIG = __DIR__ . '/../../../_contract/page-config.json';

    /**
     * Set to 1 to rewrite the markup contract from what the host prints
     */
    private const REWRITE_MARKUP = 'REWRITE_WIZARD_PAGE_MARKUP';

    /**
     * The fixture wizard's page is the shared markup contract, its page part the page configuration contract
     *
     * When the host's template, the page configuration or the frame's parts change on purpose, regenerate the file by
     * running this test once with the environment variable REWRITE_WIZARD_PAGE_MARKUP=1, review the diff of
     * `Test/_contract/wizard-page.html`, and run the browser's tests against it.
     *
     * @return void
     */
    public function testMarkupIsTheSharedMarkupContract(): void
    {
        $contract = new ContractPage();
        $page = $this->page();
        $page->open(new WizardIsland($contract->pageConfig(), $contract->merged(), 'test_wizard', '1', null));

        $markup = $this->render($page);

        if (getenv(self::REWRITE_MARKUP) === '1') {
            file_put_contents(self::MARKUP, $markup);
        }
        $expected = file_get_contents(self::MARKUP);
        self::assertIsString($expected);
        self::assertSame($this->withTheKitsWording($expected), $markup);

        $pageConfig = file_get_contents(self::PAGE_CONFIG);
        self::assertIsString($pageConfig);
        $document = json_decode($this->documentText($markup), false, 512, JSON_THROW_ON_ERROR);
        self::assertInstanceOf(\stdClass::class, $document);
        self::assertSame(
            json_encode(json_decode($pageConfig, false, 512, JSON_THROW_ON_ERROR), JSON_THROW_ON_ERROR),
            json_encode(get_object_vars($document)['page'] ?? null, JSON_THROW_ON_ERROR)
        );
    }

    /**
     * The host prints the frame's root and lines, the island's document, the kit's modules before the wizard's and
     * the frame's entry module after the root
     *
     * @return void
     */
    public function testHostPrintsTheWizardsIsland(): void
    {
        $contract = new ContractPage();
        $page = $this->page();
        $page->open(new WizardIsland($contract->pageConfig(), $contract->merged(), 'test_wizard'));

        $markup = $this->render($page);

        self::assertStringContainsString(
            '<div data-role="admin-setup-wizard" class="hui admin-setup-wizard" data-failed-text="The setup wizard',
            $markup
        );
        self::assertStringContainsString(
            'data-role="admin-setup-wizard-loading" role="status">Loading the setup',
            $markup
        );
        $document = json_decode($this->documentText($markup), true, 512, JSON_THROW_ON_ERROR);
        self::assertIsArray($document);
        self::assertIsArray($document['kit'] ?? null);
        self::assertSame('en_US', $document['kit']['locale'] ?? null);
        self::assertIsArray($document['kit']['phrases'] ?? null);
        self::assertSame('Yes', $document['kit']['phrases']['kit.switch.yes'] ?? null);
        self::assertIsArray($document['page'] ?? null);
        self::assertIsArray($document['page']['wizard'] ?? null);
        self::assertSame('test_wizard', $document['page']['wizard']['id'] ?? null);
        self::assertSame(
            [
                ...array_keys(IslandPageInterface::KIT_IMPORTS),
                '@hryvinskyi/admin-setup-wizard',
                '@test/wizard-plugin',
            ],
            array_keys($this->importMap($markup))
        );
        self::assertStringContainsString(
            '<script type="module" src="' . StaticAssets::BASE . 'Hryvinskyi_AdminSetupWizard/js/wizard/wizard.js">',
            $markup
        );
        self::assertLessThan(
            (int) strpos($markup, '<script type="importmap"'),
            (int) strpos($markup, 'data-role="admin-setup-wizard-config"')
        );
    }

    /**
     * A clash between contributions fails the page when it is opened, before the wizard's state is read
     *
     * @return void
     */
    public function testClashFailsTheOpeningBeforeTheStateIsRead(): void
    {
        $read = [];
        $contract = new ContractPage();
        $registrations = ['test_wizard' => [
            'a' => new ContributionFake(['test.close' => 'Close']),
            'b' => new ContributionFake(['test.close' => 'Shut']),
        ]];
        $island = new WizardIsland(
            $contract->pageConfig($registrations, null, static function (string $wizardId) use (&$read): void {
                $read[] = $wizardId;
            }),
            $contract->merged($registrations),
            'test_wizard'
        );

        try {
            $this->page()->open($island);
            self::fail('A page whose contributions clash was opened.');
        } catch (InvalidDeclarationException $clash) {
            self::assertSame(InvalidDeclarationException::REASON_CONTRIBUTION_CLASH, $clash->getReason());
        }
        self::assertSame([], $read);
    }

    /**
     * The host's page over the real map, module script and kit phrases, a renderer that prints each tag as asked and
     * a static repository, for an admin working in English
     *
     * @return IslandPage
     */
    private function page(): IslandPage
    {
        $assets = new StaticAssets();

        return new IslandPage(
            new ModuleScript(new ImportMapBuilder($assets, new JsonHexTag()), $assets, new PrintedTags()),
            new KitPhrases(),
            new LocaleFake('en_US'),
            $assets,
            new JsonHexTag()
        );
    }

    /**
     * Render the host's island template for a block carrying the page
     *
     * @param IslandPage $page
     * @return string
     */
    private function render(IslandPage $page): string
    {
        $block = $this->createMock(Template::class);
        $block->method('getData')->willReturnCallback(
            static fn (string $key = ''): ?IslandPage => $key === 'view_model' ? $page : null
        );
        $template = dirname((string) (new \ReflectionClass(IslandPage::class))->getFileName(), 2)
            . '/view/adminhtml/templates/island.phtml';

        return $this->include($template, $block, new EscaperFake());
    }

    /**
     * Run a template with the variables the platform's template engine gives it
     *
     * @param string $template
     * @param Template $block
     * @param Escaper $escaper
     * @return string
     */
    private function include(string $template, Template $block, Escaper $escaper): string
    {
        $level = ob_get_level();
        ob_start();
        try {
            (static function (string $template, Template $block, Escaper $escaper): void {
                include $template;
            })($template, $block, $escaper);
        } finally {
            $html = '';
            while (ob_get_level() > $level) {
                $html = (string) ob_get_clean() . $html;
            }
        }

        return $html;
    }

    /**
     * The contract's markup with the kit's part of its document as the kit's phrase service words it now
     *
     * @param string $contract
     * @return string
     */
    private function withTheKitsWording(string $contract): string
    {
        $serializer = new JsonHexTag();
        $document = json_decode($this->documentText($contract), true, 512, JSON_THROW_ON_ERROR);
        self::assertIsArray($document);
        self::assertIsArray($document['kit'] ?? null);
        $copied = '{"kit":' . $serializer->serialize($document['kit']) . ',';
        $current = '{"kit":' . $serializer->serialize(
            ['locale' => 'en_US', 'phrases' => (new KitPhrases())->getPhrases()]
        ) . ',';
        self::assertStringContainsString($copied, $contract, 'The contract\'s document opens with the kit\'s part');

        return str_replace($copied, $current, $contract);
    }

    /**
     * The island's document as the markup prints it
     *
     * @param string $markup
     * @return string
     */
    private function documentText(string $markup): string
    {
        return $this->between($markup, 'data-role="admin-setup-wizard-config">', '</script>');
    }

    /**
     * Read the import map out of the printed markup
     *
     * @param string $markup
     * @return array<string, mixed>
     */
    private function importMap(string $markup): array
    {
        $map = json_decode(
            $this->between($markup, '<script type="importmap">', '</script>'),
            true,
            512,
            JSON_THROW_ON_ERROR
        );
        self::assertIsArray($map);
        self::assertIsArray($map['imports'] ?? null);
        $imports = [];
        foreach ($map['imports'] as $specifier => $address) {
            $imports[(string) $specifier] = $address;
        }

        return $imports;
    }

    /**
     * The text between the first `$start` and the next `$end`
     *
     * @param string $markup
     * @param string $start
     * @param string $end
     * @return string
     */
    private function between(string $markup, string $start, string $end): string
    {
        $from = strpos($markup, $start);
        self::assertNotFalse($from, sprintf('The markup holds no %s', $start));
        $from += strlen($start);
        $to = strpos($markup, $end, $from);
        self::assertNotFalse($to, sprintf('The markup holds no %s after %s', $end, $start));

        return substr($markup, $from, $to - $from);
    }
}
