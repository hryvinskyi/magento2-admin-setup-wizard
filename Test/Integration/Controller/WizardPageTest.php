<?php
/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

declare(strict_types=1);

namespace Hryvinskyi\AdminSetupWizard\Test\Integration\Controller;

use Hryvinskyi\AdminSetupWizard\Api\Exception\InvalidDeclarationException;
use Hryvinskyi\AdminSetupWizard\Api\WizardSessionInterface;
use Hryvinskyi\AdminSetupWizard\Test\Integration\Fixture\DeclaresTestContributions;
use Hryvinskyi\AdminSetupWizard\Test\Integration\Fixture\DeclaresTestWizards;
use Magento\Backend\Block\Menu;
use Magento\Backend\Block\Widget\Breadcrumbs;
use Magento\Backend\Model\Menu\Item;
use Magento\Framework\App\Request\Http as HttpRequest;
use Magento\Framework\View\LayoutInterface;
use Magento\TestFramework\Fixture\AppArea;
use Magento\TestFramework\Fixture\AppIsolation;
use Magento\TestFramework\Fixture\DbIsolation;
use Magento\TestFramework\TestCase\AbstractBackendController;

/**
 * A wizard's page, rendered by the real admin for a signed-in administrator through the admin page host: the kit's
 * stylesheet, the frame's and a contributed one in that order, the root `admin-setup-wizard hui` with its loading
 * line, the island's document whose kit part carries the admin's locale and the kit's phrases and whose page part is
 * a page configuration the browser can read whose addresses are the session's, the import map with the kit's four
 * specifiers first, then the SDK and the contribution's, and one entry module, the frame's; the page is the named
 * wizard's alone, under the definition's title and menu item
 *
 * The frame's built files do not exist yet: the page is checked for what it asks for, not for a script that ran. The
 * parent class adds the access tests for the wizard's own rule. One page is rendered per test: the application keeps
 * one layout.
 */
#[AppArea('adminhtml'), AppIsolation(true), DbIsolation(true)]
class WizardPageTest extends AbstractBackendController
{
    use DeclaresTestWizards;
    use DeclaresTestContributions;

    private const INDEX = 'backend/hryvinskyi_setup_wizard/wizard/index/id/';

    /**
     * @var string
     */
    protected $resource = 'Magento_Backend::stores';

    /**
     * @var string
     */
    protected $uri = self::INDEX . 'test_wizard';

    /**
     * @var string
     */
    protected $httpMethod = HttpRequest::METHOD_GET;

    /**
     * Declare the test wizards and the test plug-in's contribution
     *
     * @inheritDoc
     */
    protected function setUp(): void
    {
        parent::setUp();
        $this->declareTestWizards();
        $this->declareTestContributions();
    }

    /**
     * Take the test wizards and the contributions away
     *
     * @inheritDoc
     */
    protected function tearDown(): void
    {
        $this->forgetTestContributions();
        $this->forgetTestWizards();
        parent::tearDown();
    }

    /**
     * The page of `test_wizard` links the stylesheets in order, holds the root, a configuration document built for the
     * session, the import map with every specifier and one entry module
     *
     * @return void
     */
    public function testPageOfTheTestWizard(): void
    {
        $xpath = $this->page(self::INDEX . 'test_wizard');

        $hrefs = array_map(
            static fn (\DOMElement $link): string => $link->getAttribute('href'),
            $this->elements($xpath, '//link[@rel="stylesheet"]')
        );
        $kit = $this->position($hrefs, '/Hryvinskyi_AdminUi/css/admin-ui.css');
        $frame = $this->position($hrefs, '/Hryvinskyi_AdminSetupWizard/css/wizard.css');
        $contributed = $this->position($hrefs, '/Hryvinskyi_AdminSetupWizard/css/test/wizard-plugin.css');
        self::assertLessThan($frame, $kit, 'the kit\'s stylesheet is linked before the frame\'s');
        self::assertLessThan($contributed, $frame, 'the frame\'s stylesheet is linked before a contributed one');

        $roots = $this->elements($xpath, '//div[@data-role="admin-setup-wizard"]');
        self::assertCount(1, $roots);
        $classes = preg_split('/\s+/', trim($roots[0]->getAttribute('class'))) ?: [];
        self::assertContains('admin-setup-wizard', $classes);
        self::assertContains('hui', $classes);
        self::assertNotSame('', trim($roots[0]->getAttribute('data-failed-text')));
        $loading = $this->elements(
            $xpath,
            '//div[@data-role="admin-setup-wizard"]/p[@data-role="admin-setup-wizard-loading"]'
        );
        self::assertCount(1, $loading);
        self::assertNotSame('', trim($loading[0]->textContent));

        $config = $this->config($xpath);
        self::assertSame(
            [
                'id' => 'test_wizard',
                'title' => 'Set up the test feature',
                'breadcrumbs' => ['Stores', 'Test setup'],
                'icon' => 'sliders',
                'reach' => 'store',
            ],
            $config['wizard'] ?? null
        );
        $session = $this->testObjectManager()->get(WizardSessionInterface::class);
        self::assertInstanceOf(WizardSessionInterface::class, $session);
        $described = json_decode(
            json_encode($session->describe('test_wizard'), JSON_THROW_ON_ERROR),
            true,
            512,
            JSON_THROW_ON_ERROR
        );
        self::assertIsArray($described);
        self::assertSame($this->formKey(), $config['formKey'] ?? null);
        self::assertSame($described['endpoints'] ?? null, $config['endpoints'] ?? null);
        self::assertSame($described['links'] ?? null, $config['links'] ?? null);
        self::assertIsString($config['locale'] ?? null);
        self::assertNotSame('', $config['locale']);

        $phrases = $config['phrases'] ?? null;
        self::assertIsArray($phrases);
        self::assertNotSame('', $phrases['frame.loading'] ?? '');
        self::assertNotSame('', $phrases['frame.failed'] ?? '');
        self::assertSame('Store identity', $phrases['test.step.title'] ?? null);
        self::assertSame([['id' => 'test_plugin', 'module' => '@test/wizard-plugin']], $config['plugins'] ?? null);
        self::assertSame('default', $config['initialScope'] ?? null);
        $state = $config['state'] ?? null;
        self::assertIsArray($state);
        self::assertIsArray($state['scopes'] ?? null);
        self::assertContains('default', array_column($state['scopes'], 'id'));
        self::assertIsArray($state['settings'] ?? null);
        self::assertContains('store_name', array_column($state['settings'], 'key'));
        self::assertIsArray($state['items'] ?? null);
        self::assertArrayHasKey('test_item', $state['items']);
        self::assertSame(['test_plugin' => ['default' => ['limit' => 3]]], $config['extensions'] ?? null);

        $kit = $this->kit($xpath);
        self::assertSame($config['locale'], $kit['locale'] ?? null);
        self::assertIsArray($kit['phrases'] ?? null);
        self::assertNotSame('', $kit['phrases']['kit.switch.yes'] ?? '');
        self::assertArrayNotHasKey('frame.switch.yes', $phrases, 'the switch is worded by the kit');

        $imports = $this->imports($xpath);
        self::assertSame(
            [
                'preact',
                'preact/hooks',
                'preact/jsx-runtime',
                '@hryvinskyi/admin-ui',
                '@hryvinskyi/admin-setup-wizard',
                '@test/wizard-plugin',
            ],
            array_keys($imports)
        );
        foreach (['preact', 'preact/hooks', 'preact/jsx-runtime', '@hryvinskyi/admin-ui'] as $specifier) {
            self::assertStringContainsString('/Hryvinskyi_AdminUi/js/admin-ui/', $imports[$specifier] ?? '');
        }
        self::assertStringContainsString(
            '/Hryvinskyi_AdminSetupWizard/js/test/wizard-plugin',
            $imports['@test/wizard-plugin'] ?? ''
        );
        self::assertStringContainsString(
            '/Hryvinskyi_AdminSetupWizard/js/wizard/sdk',
            $imports['@hryvinskyi/admin-setup-wizard'] ?? ''
        );
        self::assertCount(1, $this->elements($xpath, '//script[@type="module"]'));
        self::assertCount(
            1,
            $this->elements(
                $xpath,
                '//script[@type="module"][contains(@src, "/Hryvinskyi_AdminSetupWizard/js/wizard/wizard")]'
            )
        );
    }

    /**
     * The page carries the definition's title and breadcrumbs, highlights its menu item, and drops the admin's own
     * title bar, since the frame carries the heading
     *
     * The admin's breadcrumbs block keeps its trail but prints nothing in this platform version, so the trail is read
     * from the block itself.
     *
     * @return void
     */
    public function testTitleBreadcrumbsAndActiveMenuAreTheDefinitions(): void
    {
        $xpath = $this->page(self::INDEX . 'test_wizard');

        $titles = $this->elements($xpath, '//head/title');
        self::assertCount(1, $titles);
        self::assertStringStartsWith('Set up the test feature', trim($titles[0]->textContent));
        $layout = $this->testObjectManager()->get(LayoutInterface::class);
        self::assertInstanceOf(LayoutInterface::class, $layout);
        $breadcrumbs = $layout->getBlock('breadcrumbs');
        self::assertInstanceOf(Breadcrumbs::class, $breadcrumbs);
        $trail = (fn (): array => $this->_links)->call($breadcrumbs);
        $labels = array_map(
            static fn (mixed $link): string => is_array($link) && is_scalar($link['label'] ?? null)
                ? (string) $link['label']
                : '',
            $trail
        );
        self::assertSame(['Stores', 'Test setup'], array_slice($labels, -2));
        $menu = $layout->getBlock('menu');
        self::assertInstanceOf(Menu::class, $menu);
        $active = $menu->getActiveItemModel();
        self::assertInstanceOf(Item::class, $active);
        self::assertSame('Magento_Backend::stores', $active->getId());
        self::assertFalse($layout->getBlock('page.title'));
    }

    /**
     * `other_wizard`, whose reach is the default scope, offers no other scope, even when the address names a store
     * view, and sees none of `test_wizard`'s contribution
     *
     * @return void
     */
    public function testOtherWizardOffersTheDefaultScopeAndNothingOfTheTestWizards(): void
    {
        $xpath = $this->page(self::INDEX . 'other_wizard/store/' . $this->storeViewId());

        $config = $this->config($xpath);
        self::assertIsArray($config['wizard'] ?? null);
        self::assertSame('default', $config['wizard']['reach'] ?? null);
        self::assertSame('default', $config['initialScope'] ?? null);
        $state = $config['state'] ?? null;
        self::assertIsArray($state);
        self::assertIsArray($state['scopes'] ?? null);
        self::assertSame(['default'], array_column($state['scopes'], 'id'));
        self::assertIsArray($config['links'] ?? null);
        self::assertIsArray($config['links']['advanced'] ?? null);
        self::assertSame(['default'], array_keys($config['links']['advanced']));
        $phrases = $config['phrases'] ?? null;
        self::assertIsArray($phrases);
        self::assertArrayHasKey('frame.loading', $phrases);
        self::assertArrayNotHasKey('test.step.title', $phrases);
        self::assertSame([], $config['plugins'] ?? null);
        self::assertSame([], $config['extensions'] ?? null);
        self::assertArrayNotHasKey('@test/wizard-plugin', $this->imports($xpath));
        self::assertArrayHasKey('@hryvinskyi/admin-setup-wizard', $this->imports($xpath));
        self::assertSame([], $this->elements($xpath, '//link[contains(@href, "css/test/wizard-plugin")]'));
    }

    /**
     * A store view the address names, within the wizard's reach, is where the page opens
     *
     * @return void
     */
    public function testOpensAtTheStoreViewTheAddressNames(): void
    {
        $storeViewId = $this->storeViewId();

        $config = $this->config($this->page(self::INDEX . 'test_wizard/store/' . $storeViewId));

        self::assertSame('store:' . $storeViewId, $config['initialScope'] ?? null);
    }

    /**
     * A wizard id nobody declared is answered as an address the admin does not know
     *
     * @return void
     */
    public function testUnknownWizardIsNotFound(): void
    {
        $this->follow(self::INDEX . 'missing_wizard');

        self::assertSame(404, $this->httpResponse()->getHttpResponseCode());
        self::assertStringNotContainsString('admin-setup-wizard-config', (string) $this->httpResponse()->getBody());
    }

    /**
     * A role without the wizard's rule gets the admin's "denied", and no page configuration
     *
     * @return void
     */
    public function testRoleWithoutTheWizardsRuleIsDenied(): void
    {
        $this->denyRule('Magento_Backend::stores');

        $this->follow(self::INDEX . 'test_wizard');

        self::assertSame(403, $this->httpResponse()->getHttpResponseCode());
        self::assertStringNotContainsString('admin-setup-wizard-config', (string) $this->httpResponse()->getBody());
    }

    /**
     * Contributions that clash fail their wizard's page with the admin's error, naming the wizard, the kind and the
     * key; the other wizard's page still renders
     *
     * @return void
     */
    public function testClashFailsThatWizardsPageAndTheOtherStillRenders(): void
    {
        $this->declareClashingContributions();

        $failure = null;
        try {
            $this->follow(self::INDEX . 'test_wizard');
        } catch (InvalidDeclarationException $clash) {
            $failure = $clash;
        }
        self::assertInstanceOf(
            InvalidDeclarationException::class,
            $failure,
            sprintf('answered %d', $this->httpResponse()->getHttpResponseCode())
        );
        self::assertSame(InvalidDeclarationException::REASON_CONTRIBUTION_CLASH, $failure->getReason());
        self::assertStringContainsString('"test_wizard"', $failure->getMessage());
        self::assertStringContainsString('phrase "test.step.title"', $failure->getMessage());
        self::assertStringNotContainsString('admin-setup-wizard-config', (string) $this->httpResponse()->getBody());

        $this->newExchange();
        $config = $this->config($this->page(self::INDEX . 'other_wizard'));
        self::assertIsArray($config['phrases'] ?? null);
        self::assertSame('Other step', $config['phrases']['other.step.title'] ?? null);
    }

    /**
     * Render a page and parse it
     *
     * @param string $path
     * @return \DOMXPath
     */
    private function page(string $path): \DOMXPath
    {
        $this->follow($path);
        $response = $this->httpResponse();
        self::assertSame(200, $response->getHttpResponseCode(), (string) $response->getBody());
        $document = new \DOMDocument();
        $errors = libxml_use_internal_errors(true);
        $document->loadHTML((string) $response->getBody());
        libxml_clear_errors();
        libxml_use_internal_errors($errors);

        return new \DOMXPath($document);
    }

    /**
     * Read the page configuration the page printed: the page part of the island's document
     *
     * @param \DOMXPath $xpath
     * @return array<mixed>
     */
    private function config(\DOMXPath $xpath): array
    {
        $document = $this->documentText($xpath);
        $object = json_decode($document, false, 512, JSON_THROW_ON_ERROR);
        self::assertInstanceOf(\stdClass::class, $object, 'the document is a JSON object');
        self::assertInstanceOf(\stdClass::class, $object->page ?? null, 'the page part is a JSON object');
        foreach (['phrases', 'extensions'] as $map) {
            self::assertInstanceOf(\stdClass::class, $object->page->{$map} ?? null, $map . ' is a JSON object');
        }
        $decoded = json_decode($document, true, 512, JSON_THROW_ON_ERROR);
        self::assertIsArray($decoded);
        self::assertIsArray($decoded['page'] ?? null);

        return $decoded['page'];
    }

    /**
     * Read the kit's part of the island's document
     *
     * @param \DOMXPath $xpath
     * @return array<mixed>
     */
    private function kit(\DOMXPath $xpath): array
    {
        $decoded = json_decode($this->documentText($xpath), true, 512, JSON_THROW_ON_ERROR);
        self::assertIsArray($decoded);
        self::assertSame(['kit', 'page'], array_keys($decoded));
        self::assertIsArray($decoded['kit']);

        return $decoded['kit'];
    }

    /**
     * Read the island's document as the page printed it
     *
     * @param \DOMXPath $xpath
     * @return string
     */
    private function documentText(\DOMXPath $xpath): string
    {
        $scripts = $this->elements(
            $xpath,
            '//div[@data-role="admin-setup-wizard"]/script[@type="application/json"]'
            . '[@data-role="admin-setup-wizard-config"]'
        );
        self::assertCount(1, $scripts);

        return $scripts[0]->textContent;
    }

    /**
     * Read the import map the page printed
     *
     * @param \DOMXPath $xpath
     * @return array<string, string>
     */
    private function imports(\DOMXPath $xpath): array
    {
        $maps = $this->elements($xpath, '//script[@type="importmap"]');
        self::assertCount(1, $maps);
        $map = json_decode($maps[0]->textContent, true, 512, JSON_THROW_ON_ERROR);
        self::assertIsArray($map);
        self::assertIsArray($map['imports'] ?? null);
        $imports = [];
        foreach ($map['imports'] as $specifier => $address) {
            self::assertIsString($address);
            $imports[(string) $specifier] = $address;
        }

        return $imports;
    }

    /**
     * Find where the first address that holds a path stands in a list of addresses
     *
     * @param list<string> $hrefs
     * @param string $path
     * @return int
     */
    private function position(array $hrefs, string $path): int
    {
        foreach ($hrefs as $index => $href) {
            if (str_contains($href, $path)) {
                return $index;
            }
        }

        self::fail(sprintf('No stylesheet at %s is linked; the page links: %s', $path, implode(', ', $hrefs)));
    }

    /**
     * Find the elements an XPath expression selects
     *
     * @param \DOMXPath $xpath
     * @param string $expression
     * @return list<\DOMElement>
     */
    private function elements(\DOMXPath $xpath, string $expression): array
    {
        $found = [];
        $nodes = $xpath->query($expression);
        foreach ($nodes === false ? [] : $nodes as $node) {
            if ($node instanceof \DOMElement) {
                $found[] = $node;
            }
        }

        return $found;
    }
}
