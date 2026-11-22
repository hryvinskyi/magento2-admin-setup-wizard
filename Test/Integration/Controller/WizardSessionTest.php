<?php
/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

declare(strict_types=1);

namespace Hryvinskyi\AdminSetupWizard\Test\Integration\Controller;

use Hryvinskyi\AdminSetupWizard\Test\Integration\Fixture\DeclaresTestWizards;
use Magento\Backend\Model\UrlInterface;
use Magento\Framework\App\Request\Http as HttpRequest;
use Magento\TestFramework\Fixture\AppArea;
use Magento\TestFramework\Fixture\AppIsolation;
use Magento\TestFramework\Fixture\DbIsolation;
use Magento\TestFramework\TestCase\AbstractBackendController;
use PHPUnit\Framework\Attributes\DataProvider;

/**
 * The session endpoint through the real admin: it answers a signed-in administrator the wizard's rule allows with the
 * session's form key and every address the wizard's page needs, addresses that work when followed; it is reached
 * without the URL secret key, and not reached signed out
 *
 * The parent class adds the access tests for the wizard's own rule.
 */
#[AppArea('adminhtml'), AppIsolation(true), DbIsolation(true)]
class WizardSessionTest extends AbstractBackendController
{
    use DeclaresTestWizards;

    private const SESSION = 'backend/hryvinskyi_setup_wizard/wizard/session/id/';

    /**
     * @var string
     */
    protected $resource = 'Magento_Backend::stores';

    /**
     * @var string
     */
    protected $uri = self::SESSION . 'test_wizard';

    /**
     * @var string
     */
    protected $httpMethod = HttpRequest::METHOD_GET;

    /**
     * Declare the test wizards and ask the way the browser does
     *
     * @inheritDoc
     */
    protected function setUp(): void
    {
        parent::setUp();
        $this->declareTestWizards();
        $this->askAsTheBrowser(HttpRequest::METHOD_GET);
    }

    /**
     * Take the test wizards away
     *
     * @inheritDoc
     */
    protected function tearDown(): void
    {
        $this->forgetTestWizards();
        parent::tearDown();
    }

    /**
     * With secret keys on, the answer carries the session's form key, the save and session endpoints that answer when
     * asked, the draft item's endpoint, and Advanced settings and Close at every scope
     *
     * @return void
     */
    public function testAnswersAFormKeyAndAddressesThatWork(): void
    {
        $this->secretKeys()->turnOnSecretKey();

        $answer = $this->answer($this->uri, 200);

        self::assertSame($this->formKey(), $answer['formKey'] ?? null);
        $endpoints = $answer['endpoints'] ?? null;
        self::assertIsArray($endpoints);
        self::assertSame(['save', 'session', 'items'], array_keys($endpoints));
        self::assertIsArray($endpoints['items']);
        self::assertSame(['test_item'], array_keys($endpoints['items']));
        self::assertIsArray($endpoints['items']['test_item']);
        $links = $answer['links'] ?? null;
        self::assertIsArray($links);
        self::assertIsArray($links['advanced'] ?? null);
        self::assertIsArray($links['close'] ?? null);
        $storeScope = 'store:' . $this->storeViewId();
        self::assertArrayHasKey('default', $links['advanced']);
        self::assertArrayHasKey($storeScope, $links['advanced']);
        self::assertSame(array_keys($links['advanced']), array_keys($links['close']));
        self::assertStringNotContainsString('/key/', $this->pathOf($endpoints['session']));
        self::assertStringContainsString('/key/', $this->pathOf($endpoints['save']));

        $this->newExchange();
        $this->askAsTheBrowser(HttpRequest::METHOD_POST, '{"changes":[]}');
        $saved = $this->answer($this->pathOf($endpoints['save']), 200);
        self::assertSame([], $saved['results'] ?? null);

        $this->newExchange();
        $this->askAsTheBrowser(HttpRequest::METHOD_GET);
        self::assertArrayHasKey('formKey', $this->answer($this->pathOf($endpoints['session']), 200));
    }

    /**
     * Every page address the answer gives opens its page for the administrator who asked
     *
     * One page per test: the application keeps one layout for its life, so a second page rendered in the same test
     * would be built on the first one's blocks.
     *
     * @param list<string> $where where the address sits in the answer; `store` stands for the store view's scope id
     * @param string $page the route the address leads to
     * @return void
     */
    #[DataProvider('pageAddresses')]
    public function testEveryPageAddressOpensItsPage(array $where, string $page): void
    {
        $this->secretKeys()->turnOnSecretKey();
        $address = $this->answer($this->uri, 200);
        foreach ($where as $key) {
            self::assertIsArray($address);
            $key = $key === 'store' ? 'store:' . $this->storeViewId() : $key;
            self::assertArrayHasKey($key, $address);
            $address = $address[$key];
        }
        $path = $this->pathOf($address);
        self::assertStringStartsWith('backend/' . $page . '/', $path);
        self::assertStringContainsString('/key/', $path);

        $this->newExchange();
        $this->httpRequest()->setMethod(HttpRequest::METHOD_GET);
        $this->follow($path);

        self::assertSame(200, $this->httpResponse()->getHttpResponseCode(), $path);
        self::assertSame($page, $this->httpRequest()->getModuleName() . '/' . $this->httpRequest()->getControllerName()
            . '/' . $this->httpRequest()->getActionName(), $path);
    }

    /**
     * The page addresses of the session answer
     *
     * @return array<string, array{list<string>, string}>
     */
    public static function pageAddresses(): array
    {
        return [
            'draft item endpoint' => [['endpoints', 'items', 'test_item', 'open'], 'admin/dashboard/index'],
            'advanced settings at default' => [['links', 'advanced', 'default'], 'admin/system_config/edit'],
            'advanced settings at the store view' => [['links', 'advanced', 'store'], 'admin/system_config/edit'],
            'close at default' => [['links', 'close', 'default'], 'admin/dashboard/index'],
            'close at the store view' => [['links', 'close', 'store'], 'admin/dashboard/index'],
        ];
    }

    /**
     * With secret keys on, the session endpoint answers a request that carries none, where another admin page asked
     * without its key is turned away
     *
     * @return void
     */
    public function testIsReachedWithoutTheSecretKey(): void
    {
        $this->secretKeys()->turnOnSecretKey();

        self::assertArrayHasKey('formKey', $this->answer($this->uri, 200));

        $this->newExchange();
        $this->httpRequest()->setMethod(HttpRequest::METHOD_GET);
        $this->follow('backend/admin/system_config/edit/section/general');
        self::assertSame(302, $this->httpResponse()->getHttpResponseCode());
    }

    /**
     * Signed out, the session endpoint hands out nothing: the admin answers with its own "session expired" answer
     *
     * @return void
     */
    public function testIsNotReachedSignedOut(): void
    {
        $this->_auth->logout();

        $this->follow($this->uri);

        $body = (string) $this->httpResponse()->getBody();
        self::assertStringNotContainsString('"formKey"', $body);
        self::assertStringContainsString('ajaxExpired', $body);
    }

    /**
     * Each wizard's session is its own: the default-scope wizard links its own configuration section at the default
     * scope alone and has no draft item, and its endpoints name it
     *
     * @return void
     */
    public function testEachWizardIsServedOnlyThroughItsOwnId(): void
    {
        $answer = $this->answer(self::SESSION . 'other_wizard', 200);

        $links = $answer['links'] ?? null;
        self::assertIsArray($links);
        self::assertIsArray($links['advanced'] ?? null);
        self::assertSame(['default'], array_keys($links['advanced']));
        self::assertIsString($links['advanced']['default']);
        self::assertStringContainsString('/section/admin/', $links['advanced']['default']);
        $endpoints = $answer['endpoints'] ?? null;
        self::assertIsArray($endpoints);
        self::assertSame([], $endpoints['items'] ?? null);
        self::assertIsString($endpoints['save'] ?? null);
        self::assertStringContainsString('/id/other_wizard/', $endpoints['save']);
    }

    /**
     * A wizard id nobody declared is answered as an address the admin does not know
     *
     * @return void
     */
    public function testUnknownWizardIsNotFound(): void
    {
        $this->follow(self::SESSION . 'missing_wizard');

        self::assertSame(404, $this->httpResponse()->getHttpResponseCode());
        self::assertStringNotContainsString('"formKey"', (string) $this->httpResponse()->getBody());
    }

    /**
     * Get the admin's URL builder, which decides whether addresses carry a secret key
     *
     * @return UrlInterface
     */
    private function secretKeys(): UrlInterface
    {
        $urls = $this->testObjectManager()->get(UrlInterface::class);
        self::assertInstanceOf(UrlInterface::class, $urls);

        return $urls;
    }
}
