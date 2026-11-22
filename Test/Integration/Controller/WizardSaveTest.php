<?php
/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

declare(strict_types=1);

namespace Hryvinskyi\AdminSetupWizard\Test\Integration\Controller;

use Hryvinskyi\AdminSetupWizard\Test\Integration\Fixture\ConcealedFields;
use Hryvinskyi\AdminSetupWizard\Test\Integration\Fixture\DeclaresTestWizards;
use Hryvinskyi\AdminSetupWizard\Test\Integration\Fixture\RecordingEventManager;
use Magento\Config\Model\Config\Structure\ElementVisibilityComposite;
use Magento\Config\Model\Config\Structure\ElementVisibilityInterface;
use Magento\Config\Model\ResourceModel\Config\Data\CollectionFactory as ConfigDataCollectionFactory;
use Magento\Framework\App\Config\ReinitableConfigInterface;
use Magento\Framework\App\Config\Storage\WriterInterface;
use Magento\Framework\App\Request\Http as HttpRequest;
use Magento\Framework\Event\ManagerInterface;
use Magento\Store\Model\ScopeInterface;
use Magento\TestFramework\Fixture\AppArea;
use Magento\TestFramework\Fixture\AppIsolation;
use Magento\TestFramework\Fixture\DbIsolation;
use Magento\TestFramework\TestCase\AbstractBackendController;

/**
 * The save endpoint through the real admin, the container and the database, called the way the wizard's browser code
 * calls it: AJAX, a JSON body, the form key in the query string, the wizard named by its id
 *
 * The parent class adds the access tests for the wizard's own rule: a role with it gets an answer, one without it the
 * admin's "denied".
 */
#[AppArea('adminhtml'), AppIsolation(true), DbIsolation(true)]
class WizardSaveTest extends AbstractBackendController
{
    use DeclaresTestWizards;

    private const SAVE = 'backend/hryvinskyi_setup_wizard/wizard/save/id/';
    private const STORE_NAME = 'general/store_information/name';
    private const DEFAULT_ENV_LOCK = 'CONFIG__DEFAULT__GENERAL__STORE_INFORMATION__NAME';
    private const EVENT_PREFIX = 'admin_system_config_changed_section_';

    /**
     * @var string
     */
    protected $resource = 'Magento_Backend::stores';

    /**
     * @var string
     */
    protected $uri = self::SAVE . 'test_wizard';

    /**
     * @var string
     */
    protected $httpMethod = HttpRequest::METHOD_POST;

    /**
     * The real event manager, while a recording one stands in for it
     *
     * @var ManagerInterface|null
     */
    private ?ManagerInterface $realEvents = null;

    /**
     * The real visibility rule, while a test rule stands in for it
     *
     * @var ElementVisibilityInterface|null
     */
    private ?ElementVisibilityInterface $realVisibility = null;

    /**
     * Declare the test wizards and send requests the way the browser does
     *
     * @inheritDoc
     */
    protected function setUp(): void
    {
        parent::setUp();
        $this->declareTestWizards();
        $this->askAsTheBrowser(HttpRequest::METHOD_POST, '{"changes":[]}');
    }

    /**
     * Put back what a test replaced, and take the test wizards away
     *
     * @inheritDoc
     */
    protected function tearDown(): void
    {
        $objectManager = $this->testObjectManager();
        if ($this->realEvents !== null) {
            $objectManager->addSharedInstance($this->realEvents, 'Magento\Framework\Event\Manager\Proxy');
            $this->realEvents = null;
        }
        if ($this->realVisibility !== null) {
            $objectManager->addSharedInstance($this->realVisibility, ElementVisibilityComposite::class);
            $this->realVisibility = null;
        }
        if (isset($_ENV[self::DEFAULT_ENV_LOCK])) {
            unset($_ENV[self::DEFAULT_ENV_LOCK]);
            $config = $objectManager->get(ReinitableConfigInterface::class);
            self::assertInstanceOf(ReinitableConfigInterface::class, $config);
            $config->reinit();
        }
        $this->forgetTestWizards();
        parent::tearDown();
    }

    /**
     * A value is stored at the default scope and at a store view in one request, and the answer's state shows both;
     * a later `inherit` removes the store view's own value; the section's change event is announced once per scope and
     * section
     *
     * @return void
     */
    public function testSavesAtTwoScopesAndInheritRemovesTheStoreViewsValue(): void
    {
        $events = $this->recordEvents();
        $storeScope = 'store:' . $this->storeViewId();

        $answer = $this->save('test_wizard', [
            ['scope' => $storeScope, 'key' => 'store_name', 'op' => 'set', 'value' => 'Store View Shop'],
            ['scope' => 'default', 'key' => 'store_name', 'op' => 'set', 'value' => 'Wizard Shop'],
            ['scope' => 'default', 'key' => 'charts', 'op' => 'set', 'value' => true],
        ]);

        self::assertSame([
            ['scope' => $storeScope, 'key' => 'store_name', 'status' => 'saved'],
            ['scope' => 'default', 'key' => 'store_name', 'status' => 'saved'],
            ['scope' => 'default', 'key' => 'charts', 'status' => 'saved'],
        ], $answer['results'] ?? null);
        self::assertSame(
            ['default' => 'Wizard Shop', $storeScope => 'Store View Shop'],
            $this->ownValues($answer, 'store_name')
        );
        self::assertSame(
            [self::EVENT_PREFIX . 'general', self::EVENT_PREFIX . 'admin', self::EVENT_PREFIX . 'general'],
            array_values(array_filter(
                $events->names,
                static fn (string $name): bool => str_starts_with($name, self::EVENT_PREFIX)
            ))
        );
        self::assertSame(
            'Store View Shop',
            $this->storedValue(self::STORE_NAME, ScopeInterface::SCOPE_STORES, 'default')
        );

        $this->newExchange();
        $this->askAsTheBrowser(HttpRequest::METHOD_POST);
        $inherited = $this->save('test_wizard', [['scope' => $storeScope, 'key' => 'store_name', 'op' => 'inherit']]);

        self::assertSame([['scope' => $storeScope, 'key' => 'store_name', 'status' => 'saved']], $inherited['results']);
        self::assertSame(['default' => 'Wizard Shop'], $this->ownValues($inherited, 'store_name'));
        self::assertSame('Wizard Shop', $this->storedValue(self::STORE_NAME, ScopeInterface::SCOPE_STORES, 'default'));
    }

    /**
     * Saving the same request again saves it again and changes nothing more
     *
     * @return void
     */
    public function testSavingTheSameRequestAgainChangesNothingMore(): void
    {
        $changes = [['scope' => 'default', 'key' => 'store_name', 'op' => 'set', 'value' => 'Twice Shop']];
        $first = $this->save('test_wizard', $changes);

        $this->newExchange();
        $this->askAsTheBrowser(HttpRequest::METHOD_POST);
        $second = $this->save('test_wizard', $changes);

        self::assertSame($first['results'], $second['results']);
        self::assertSame($this->ownValues($first, 'store_name'), $this->ownValues($second, 'store_name'));
        self::assertSame('Twice Shop', $this->storedValue(self::STORE_NAME));
    }

    /**
     * A field whose own save rule refuses the value fails as refused with the rule's message, and the other change of
     * the same request, in the same section and scope, is saved
     *
     * A refused value rolls back the configuration model's own transaction; inside the transaction the database
     * isolation keeps open, that rollback would poison every later write of the test, so this test writes for real
     * and puts the stored rows back itself.
     *
     * @return void
     */
    #[DbIsolation(false)]
    public function testRefusedFieldFailsAloneAndTheOtherChangeIsSaved(): void
    {
        $lifetime = $this->storedValue('admin/security/session_lifetime');
        $rows = $this->storedRows(['admin/security/session_lifetime', 'admin/dashboard/enable_charts']);
        try {
            $this->assertRefusedFieldFailsAlone($lifetime);
        } finally {
            $this->restoreRows(['admin/security/session_lifetime', 'admin/dashboard/enable_charts'], $rows);
        }
    }

    /**
     * Save a refused lifetime and a valid flag together and check each outcome
     *
     * @param mixed $lifetime The lifetime the store read before
     * @return void
     */
    private function assertRefusedFieldFailsAlone(mixed $lifetime): void
    {
        $answer = $this->save('test_wizard', [
            ['scope' => 'default', 'key' => 'session_lifetime', 'op' => 'set', 'value' => '30'],
            ['scope' => 'default', 'key' => 'charts', 'op' => 'set', 'value' => false],
        ]);

        $results = $answer['results'] ?? null;
        self::assertIsArray($results);
        self::assertIsArray($results[0] ?? null);
        self::assertSame('failed', $results[0]['status'] ?? null);
        self::assertSame('refused', $results[0]['reason'] ?? null);
        self::assertIsString($results[0]['message'] ?? null);
        self::assertStringContainsString('60 seconds or longer', $results[0]['message']);
        self::assertSame(['scope' => 'default', 'key' => 'charts', 'status' => 'saved'], $results[1] ?? null);
        self::assertSame('0', $this->storedValue('admin/dashboard/enable_charts'));
        self::assertSame($lifetime, $this->storedValue('admin/security/session_lifetime'));
    }

    /**
     * A user with the wizard's rule but without a changed setting's section rule gets 400 and nothing is written, not
     * even the change of a section the user may open
     *
     * @return void
     */
    public function testSettingOfASectionTheUserMayNotOpenRefusesTheRequest(): void
    {
        $charts = $this->storedValue('admin/dashboard/enable_charts');
        $this->denyRule('Magento_Config::config_general');

        $answer = $this->save('test_wizard', [
            ['scope' => 'default', 'key' => 'charts', 'op' => 'set', 'value' => $charts !== '1'],
            ['scope' => 'default', 'key' => 'store_name', 'op' => 'set', 'value' => 'Refused Shop'],
        ], 400);

        self::assertSame(['error' => 'not_allowed'], $answer);
        self::assertSame($charts, $this->storedValue('admin/dashboard/enable_charts'));
        self::assertNotSame('Refused Shop', $this->storedValue(self::STORE_NAME));
    }

    /**
     * A body that is not JSON answers 400 with the reason `body`
     *
     * @return void
     */
    public function testBodyThatIsNotJsonAnswers400(): void
    {
        $this->httpRequest()->setContent('changes=all');

        self::assertSame(['error' => 'body'], $this->answer($this->uri, 400));
    }

    /**
     * A wizard id nobody declared is answered as an address the admin does not know
     *
     * @return void
     */
    public function testUnknownWizardIsNotFound(): void
    {
        $this->follow(self::SAVE . 'missing_wizard');

        self::assertSame(404, $this->httpResponse()->getHttpResponseCode());
        self::assertStringNotContainsString('"results"', (string) $this->httpResponse()->getBody());
    }

    /**
     * A value the deployment configuration fixes: the change fails as locked and nothing is written
     *
     * @return void
     */
    public function testValueFixedByTheDeploymentConfigurationFailsAsLocked(): void
    {
        $_ENV[self::DEFAULT_ENV_LOCK] = 'Locked shop';
        $config = $this->testObjectManager()->get(ReinitableConfigInterface::class);
        self::assertInstanceOf(ReinitableConfigInterface::class, $config);
        $config->reinit();

        $answer = $this->save('test_wizard', [
            ['scope' => 'default', 'key' => 'store_name', 'op' => 'set', 'value' => 'Unlocked shop'],
        ]);

        self::assertSame(
            [['scope' => 'default', 'key' => 'store_name', 'status' => 'failed', 'reason' => 'locked']],
            $answer['results'] ?? null
        );
        self::assertSame('Locked shop', $this->storedValue(self::STORE_NAME));
        unset($_ENV[self::DEFAULT_ENV_LOCK]);
        self::assertNotSame('Unlocked shop', $this->storedValue(self::STORE_NAME));
    }

    /**
     * A field the configuration page's visibility rule disables is locked at every scope in the state, and a change
     * of it fails as locked without being written
     *
     * @return void
     */
    public function testFieldThePageDisablesFailsAsLocked(): void
    {
        $this->concealField('general/store_information/city');
        $city = $this->storedValue('general/store_information/city');

        $answer = $this->save('test_wizard', [
            ['scope' => 'default', 'key' => 'store_city', 'op' => 'set', 'value' => 'Hidden City'],
        ]);

        self::assertSame(
            [['scope' => 'default', 'key' => 'store_city', 'status' => 'failed', 'reason' => 'locked']],
            $answer['results'] ?? null
        );
        $locks = $this->setting($answer, 'store_city')['locks'] ?? null;
        self::assertIsArray($locks);
        self::assertSame($this->scopeIds($answer, ['default', 'website']), array_keys($locks));
        self::assertSame($city, $this->storedValue('general/store_information/city'));
    }

    /**
     * Each wizard named by the address saves only its own settings and answers its own state; a setting of the other
     * wizard is unknown
     *
     * @return void
     */
    public function testEachWizardIsServedOnlyThroughItsOwnId(): void
    {
        $other = $this->save('other_wizard', [
            ['scope' => 'default', 'key' => 'single_store', 'op' => 'set', 'value' => false],
        ]);
        self::assertSame([['scope' => 'default', 'key' => 'single_store', 'status' => 'saved']], $other['results']);
        self::assertSame(['default'], $this->scopeIds($other));
        $state = $other['state'] ?? null;
        self::assertIsArray($state);
        self::assertIsArray($state['settings'] ?? null);
        self::assertSame(['single_store', 'charts'], array_column($state['settings'], 'key'));

        $this->newExchange();
        $this->askAsTheBrowser(HttpRequest::METHOD_POST);
        self::assertSame(['error' => 'unknown_setting'], $this->save('test_wizard', [
            ['scope' => 'default', 'key' => 'single_store', 'op' => 'set', 'value' => false],
        ], 400));
    }

    /**
     * Read the rows stored at the default scope for config paths
     *
     * @param list<string> $paths
     * @return array<string, string> The raw value keyed by path; a path without a row is absent
     */
    private function storedRows(array $paths): array
    {
        $collections = $this->testObjectManager()->get(ConfigDataCollectionFactory::class);
        self::assertInstanceOf(ConfigDataCollectionFactory::class, $collections);
        $collection = $collections->create();
        $collection->addFieldToFilter('path', ['in' => $paths]);
        $collection->addFieldToFilter('scope', 'default');
        $rows = [];
        foreach ($collection->getItems() as $row) {
            $path = $row->getData('path');
            $value = $row->getData('value');
            self::assertIsString($path);
            self::assertIsScalar($value, $path . ' holds no value it could be put back with');
            $rows[$path] = (string) $value;
        }

        return $rows;
    }

    /**
     * Put the default scope's rows of config paths back as they were read
     *
     * @param list<string> $paths
     * @param array<string, string> $rows
     * @return void
     */
    private function restoreRows(array $paths, array $rows): void
    {
        $writer = $this->testObjectManager()->get(WriterInterface::class);
        self::assertInstanceOf(WriterInterface::class, $writer);
        foreach ($paths as $path) {
            if (array_key_exists($path, $rows)) {
                $writer->save($path, $rows[$path]);
                continue;
            }
            $writer->delete($path);
        }
    }

    /**
     * Post changes to a wizard's save endpoint and decode the answer
     *
     * @param string $wizardId
     * @param list<array<string, mixed>> $changes
     * @param int $status
     * @return array<mixed>
     */
    private function save(string $wizardId, array $changes, int $status = 200): array
    {
        $this->httpRequest()->setContent((string) json_encode(['changes' => $changes]));

        return $this->answer(self::SAVE . $wizardId, $status);
    }

    /**
     * Find a setting of the state in an answer
     *
     * @param array<mixed> $answer
     * @param string $key
     * @return array<mixed>
     */
    private function setting(array $answer, string $key): array
    {
        $state = $answer['state'] ?? null;
        self::assertIsArray($state, (string) json_encode($answer));
        self::assertIsArray($state['settings'] ?? null);
        foreach ($state['settings'] as $setting) {
            if (is_array($setting) && ($setting['key'] ?? null) === $key) {
                return $setting;
            }
        }
        self::fail(sprintf('The state has no setting "%s".', $key));
    }

    /**
     * Read a setting's own values from the state in an answer
     *
     * @param array<mixed> $answer
     * @param string $key
     * @return array<mixed>
     */
    private function ownValues(array $answer, string $key): array
    {
        $values = $this->setting($answer, $key)['values'] ?? null;
        self::assertIsArray($values);

        return $values;
    }

    /**
     * Read the scope ids of the state in an answer, of the levels given
     *
     * @param array<mixed> $answer
     * @param list<string> $types
     * @return list<mixed>
     */
    private function scopeIds(array $answer, array $types = ['default', 'website', 'store']): array
    {
        $state = $answer['state'] ?? null;
        self::assertIsArray($state);
        self::assertIsArray($state['scopes'] ?? null);
        $ids = [];
        foreach ($state['scopes'] as $scope) {
            if (is_array($scope) && in_array($scope['type'] ?? null, $types, true)) {
                $ids[] = $scope['id'] ?? null;
            }
        }

        return $ids;
    }

    /**
     * Have every event dispatched from now on noted
     *
     * @return RecordingEventManager
     */
    private function recordEvents(): RecordingEventManager
    {
        $objectManager = $this->testObjectManager();
        $real = $objectManager->get(ManagerInterface::class);
        self::assertInstanceOf(ManagerInterface::class, $real);
        $this->realEvents = $real;
        $recorder = new RecordingEventManager($real);
        $objectManager->addSharedInstance($recorder, 'Magento\Framework\Event\Manager\Proxy');

        return $recorder;
    }

    /**
     * Have the configuration page's visibility rule disable a field from now on
     *
     * @param string $pagePath
     * @return void
     */
    private function concealField(string $pagePath): void
    {
        $objectManager = $this->testObjectManager();
        $real = $objectManager->get(ElementVisibilityInterface::class);
        self::assertInstanceOf(ElementVisibilityInterface::class, $real);
        $this->realVisibility = $real;
        $objectManager->addSharedInstance(new ConcealedFields($real, [$pagePath]), ElementVisibilityComposite::class);
        $this->dropWizardServices();
    }
}
