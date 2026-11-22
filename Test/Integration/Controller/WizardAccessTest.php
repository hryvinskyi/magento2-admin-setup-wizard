<?php
/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

declare(strict_types=1);

namespace Hryvinskyi\AdminSetupWizard\Test\Integration\Controller;

use Hryvinskyi\AdminSetupWizard\Test\Integration\Fixture\DeclaresTestWizards;
use Hryvinskyi\AdminSetupWizard\Test\Integration\Fixture\TestItemProvider;
use Magento\Framework\App\Request\Http as HttpRequest;
use Magento\TestFramework\Fixture\AppArea;
use Magento\TestFramework\Fixture\AppIsolation;
use Magento\TestFramework\Fixture\DbIsolation;
use Magento\TestFramework\TestCase\AbstractBackendController;
use PHPUnit\Framework\Attributes\DataProvider;

/**
 * Both endpoints are closed to an administrator whose role lacks the named wizard's rule: the admin answers its
 * "denied" and the action never runs, whatever the request carries; the rule is the named wizard's own, and a draft
 * item the user's role does not allow is absent from the state and the session
 */
#[AppArea('adminhtml'), AppIsolation(true), DbIsolation(true)]
class WizardAccessTest extends AbstractBackendController
{
    use DeclaresTestWizards;

    private const ACTION = 'backend/hryvinskyi_setup_wizard/wizard/';

    /**
     * @var string
     */
    protected $resource = 'Magento_Backend::stores';

    /**
     * @var string
     */
    protected $uri = self::ACTION . 'session/id/test_wizard';

    /**
     * @var string
     */
    protected $httpMethod = HttpRequest::METHOD_GET;

    /**
     * Declare the test wizards
     *
     * @inheritDoc
     */
    protected function setUp(): void
    {
        parent::setUp();
        $this->declareTestWizards();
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
     * A role without the wizard's rule gets the admin's "denied" from each endpoint, asked the way the browser asks
     *
     * @param string $action
     * @param string $method
     * @param string $body
     * @return void
     */
    #[DataProvider('endpoints')]
    public function testRoleWithoutTheWizardsRuleIsDenied(string $action, string $method, string $body): void
    {
        $this->askAsTheBrowser($method, $body);
        $this->denyRule('Magento_Backend::stores');

        $this->follow(self::ACTION . $action . '/id/test_wizard');

        $body = (string) $this->httpResponse()->getBody();
        self::assertSame(403, $this->httpResponse()->getHttpResponseCode());
        self::assertStringNotContainsString('"formKey"', $body);
        self::assertStringNotContainsString('"results"', $body);
    }

    /**
     * Each endpoint, with the method and body the browser sends
     *
     * @return array<string, array{string, string, string}>
     */
    public static function endpoints(): array
    {
        return [
            'save' => ['save', HttpRequest::METHOD_POST, '{"changes":[]}'],
            'session' => ['session', HttpRequest::METHOD_GET, ''],
        ];
    }

    /**
     * A wizard id nobody declared is answered as an address the admin does not know, by each endpoint
     *
     * @param string $action
     * @param string $method
     * @param string $body
     * @return void
     */
    #[DataProvider('endpoints')]
    public function testUnknownWizardIsNotFound(string $action, string $method, string $body): void
    {
        $this->askAsTheBrowser($method, $body);

        $this->follow(self::ACTION . $action . '/id/missing_wizard');

        self::assertSame(404, $this->httpResponse()->getHttpResponseCode());
    }

    /**
     * A draft item whose rule the user's role lacks is absent from the state a save answers and from the session; with
     * the rule it is in both
     *
     * @return void
     */
    public function testItemTheUserMayNotSeeIsAbsentFromStateAndSession(): void
    {
        self::assertSame(['test_item'], $this->itemIds());

        $this->newExchange();
        $this->denyRule(TestItemProvider::RULE);

        self::assertSame([], $this->itemIds());
    }

    /**
     * Read the draft item ids of the state a save answers and of the session, which must agree
     *
     * @return list<string>
     */
    private function itemIds(): array
    {
        $this->askAsTheBrowser(HttpRequest::METHOD_POST, '{"changes":[]}');
        $saved = $this->answer(self::ACTION . 'save/id/test_wizard', 200);
        $state = $saved['state'] ?? null;
        self::assertIsArray($state);
        self::assertIsArray($state['items'] ?? null);

        $this->newExchange();
        $this->askAsTheBrowser(HttpRequest::METHOD_GET);
        $session = $this->answer(self::ACTION . 'session/id/test_wizard', 200);
        $endpoints = $session['endpoints'] ?? null;
        self::assertIsArray($endpoints);
        self::assertIsArray($endpoints['items'] ?? null);

        $stateItems = array_map('strval', array_keys($state['items']));
        self::assertSame($stateItems, array_map('strval', array_keys($endpoints['items'])));
        $this->newExchange();

        return $stateItems;
    }
}
