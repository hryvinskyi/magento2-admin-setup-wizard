<?php
/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

declare(strict_types=1);

namespace Hryvinskyi\AdminSetupWizard\Test\Integration\Setting;

use Hryvinskyi\AdminSetupWizard\Api\Exception\InvalidDeclarationException;
use Hryvinskyi\AdminSetupWizard\Api\WizardStateInterface;
use Hryvinskyi\AdminSetupWizard\Model\Setting\SettingDescriptors;
use Hryvinskyi\AdminSetupWizard\Model\Wizard\WizardDefinitions;
use Magento\Backend\Model\Auth;
use Magento\Backend\Model\Authorization\RoleLocator;
use Magento\Config\Model\Config\Reader\Source\Deployed\SettingChecker;
use Magento\Framework\Acl\Builder as AclBuilder;
use Magento\Framework\App\Config\ReinitableConfigInterface;
use Magento\Framework\App\Config\ScopeConfigInterface;
use Magento\Framework\App\Config\Storage\WriterInterface;
use Magento\Store\Model\ScopeInterface;
use Magento\Store\Model\StoreManagerInterface;
use Magento\TestFramework\Bootstrap as TestBootstrap;
use Magento\TestFramework\Fixture\AppArea;
use Magento\TestFramework\Fixture\AppIsolation;
use Magento\TestFramework\Fixture\DbIsolation;
use Magento\TestFramework\Helper\Bootstrap;
use Magento\TestFramework\ObjectManager;
use PHPUnit\Framework\TestCase;

/**
 * A wizard's state read through the real container from the database, the shipped config, the configuration page's
 * fields and the signed-in administrator's access rules
 *
 * Three wizards are declared for the test before the registries are built, and taken away again after it:
 * `test_wizard` (every scope) edits the store's name, city and first day of the week from the general section and the
 * general contact's name from the store email addresses section; `other_wizard` (the default scope alone) edits the
 * store's name and single-store mode; `broken_wizard` declares a setting under a two-segment path.
 *
 * @phpstan-import-type State from WizardStateInterface
 * @phpstan-import-type Setting from WizardStateInterface
 */
#[AppArea('adminhtml'), DbIsolation(true)]
class WizardStateTest extends TestCase
{
    private const STORE_NAME = 'general/store_information/name';
    private const STORE_CITY = 'general/store_information/city';
    private const FIRST_DAY = 'general/locale/firstday';
    private const SENDER_NAME = 'trans_email/ident_general/name';
    private const SINGLE_STORE = 'general/single_store_mode/enabled';
    private const GENERAL_SECTION_RULE = 'Magento_Config::config_general';
    private const WEBSITE_ENV_LOCK = 'CONFIG__WEBSITES__BASE__GENERAL__STORE_INFORMATION__NAME';
    private const DEFAULT_ENV_LOCK = 'CONFIG__DEFAULT__GENERAL__STORE_INFORMATION__NAME';
    private const DEFINITION = [
        'title' => 'Set up the test feature',
        'acl_resource' => 'Magento_Backend::admin',
        'menu_id' => 'Magento_Backend::stores',
        'config_section' => 'general',
        'close_route' => 'adminhtml/dashboard/index',
    ];

    /**
     * Declare the test wizards and sign the administrator in, as the wizard's page is opened by one
     *
     * @return void
     */
    protected function setUp(): void
    {
        $objectManager = $this->objectManager();
        $objectManager->addSharedInstance(
            $objectManager->create(WizardDefinitions::class, ['definitions' => [
                'test_wizard' => self::DEFINITION,
                'other_wizard' => self::DEFINITION + ['reach' => 'default'],
                'broken_wizard' => self::DEFINITION,
            ]]),
            WizardDefinitions::class
        );
        $objectManager->addSharedInstance(
            $objectManager->create(SettingDescriptors::class, ['descriptors' => [
                'test_wizard' => [
                    'store_name' => ['path' => self::STORE_NAME, 'kind' => 'text', 'step' => 'identity'],
                    'store_city' => ['path' => self::STORE_CITY, 'kind' => 'text', 'step' => 'identity'],
                    'first_day' => ['path' => self::FIRST_DAY, 'kind' => 'choice', 'step' => 'locale'],
                    'sender_name' => ['path' => self::SENDER_NAME, 'kind' => 'text', 'step' => 'contacts'],
                ],
                'other_wizard' => [
                    'store_name' => ['path' => self::STORE_NAME, 'kind' => 'text', 'step' => 'identity'],
                    'single_store' => ['path' => self::SINGLE_STORE, 'kind' => 'flag', 'step' => 'basics'],
                ],
                'broken_wizard' => [
                    'store_name' => ['path' => 'store_information/name', 'kind' => 'text', 'step' => 'identity'],
                ],
            ]]),
            SettingDescriptors::class
        );
        $auth = $objectManager->get(Auth::class);
        self::assertInstanceOf(Auth::class, $auth);
        $auth->login(TestBootstrap::ADMIN_NAME, TestBootstrap::ADMIN_PASSWORD);
    }

    /**
     * Take the test wizards away, sign the administrator out, rebuild the access list from the stored roles, and
     * forget a lock a test set together with the config read under it
     *
     * @return void
     */
    protected function tearDown(): void
    {
        $objectManager = $this->objectManager();
        $objectManager->removeSharedInstance(WizardDefinitions::class);
        $objectManager->removeSharedInstance(SettingDescriptors::class);
        $auth = $objectManager->get(Auth::class);
        self::assertInstanceOf(Auth::class, $auth);
        $auth->logout();
        $acl = $objectManager->get(AclBuilder::class);
        self::assertInstanceOf(AclBuilder::class, $acl);
        $acl->resetRuntimeAcl();
        if (isset($_ENV[self::WEBSITE_ENV_LOCK]) || isset($_ENV[self::DEFAULT_ENV_LOCK])) {
            unset($_ENV[self::WEBSITE_ENV_LOCK], $_ENV[self::DEFAULT_ENV_LOCK]);
            $this->reinitConfig();
        }
    }

    /**
     * A value stored at a store view is that store view's own, under its scope id
     *
     * @return void
     */
    public function testValueStoredAtAStoreViewIsThatScopesOwn(): void
    {
        [, $storeId, $storeScope] = $this->mainScopes();
        $this->writer()->save(self::STORE_NAME, 'Store view shop', ScopeInterface::SCOPE_STORES, $storeId);

        $state = $this->state('test_wizard');

        self::assertContains($storeScope, array_column($state['scopes'], 'id'));
        self::assertSame('Store view shop', $this->values($this->setting($state, 'store_name'))[$storeScope] ?? null);
    }

    /**
     * With nothing stored at the default scope, the shipped value is reported as built in and the default scope has
     * no value of its own
     *
     * @return void
     */
    public function testNothingStoredShowsTheShippedValueAsBuiltIn(): void
    {
        $this->writer()->delete(self::FIRST_DAY);

        $firstDay = $this->setting($this->state('test_wizard'), 'first_day');

        self::assertSame('0', $firstDay['builtIn']);
        self::assertArrayNotHasKey('default', $this->values($firstDay));
        self::assertSame('choice', $firstDay['kind']);
        self::assertContains('0', array_column($firstDay['options'], 'value'));
    }

    /**
     * A row left behind at a store view for a setting that cannot be set per store view is not reported; the
     * website's own is
     *
     * @return void
     */
    public function testRowOutsideTheSettingsReachIsNotReported(): void
    {
        [$websiteId, $storeId, $storeScope, $websiteScope] = $this->mainScopes();
        $this->writer()->save(self::STORE_CITY, 'Website city', ScopeInterface::SCOPE_WEBSITES, $websiteId);
        $this->writer()->save(self::STORE_CITY, 'Store view city', ScopeInterface::SCOPE_STORES, $storeId);

        $city = $this->setting($this->state('test_wizard'), 'store_city');

        self::assertSame('website', $city['reach']);
        self::assertSame('Website city', $this->values($city)[$websiteScope] ?? null);
        self::assertArrayNotHasKey($storeScope, $this->values($city));
    }

    /**
     * A default-reach wizard offers the default scope alone, and reports no value of a website or a store view even
     * for a setting its field lets be set per store view
     *
     * @return void
     */
    public function testDefaultReachWizardHoldsTheDefaultScopeOnly(): void
    {
        [$websiteId, $storeId] = $this->mainScopes();
        $this->writer()->save(self::STORE_NAME, 'Default shop');
        $this->writer()->save(self::STORE_NAME, 'Website shop', ScopeInterface::SCOPE_WEBSITES, $websiteId);
        $this->writer()->save(self::STORE_NAME, 'Store view shop', ScopeInterface::SCOPE_STORES, $storeId);

        $state = $this->state('other_wizard');
        $storeName = $this->setting($state, 'store_name');

        self::assertSame(['default'], array_column($state['scopes'], 'id'));
        self::assertSame('default', $storeName['reach']);
        self::assertSame(['default' => 'Default shop'], $this->values($storeName));
        self::assertSame('flag', $this->setting($state, 'single_store')['kind']);
    }

    /**
     * An administrator whose role may open the general section sees its settings; one whose role may not sees only
     * the setting of the section it may open
     *
     * @return void
     */
    public function testSettingsOfASectionTheUserMayNotOpenAreLeftOut(): void
    {
        self::assertSame(
            ['store_name', 'store_city', 'first_day', 'sender_name'],
            array_column($this->state('test_wizard')['settings'], 'key')
        );

        $this->denyTheGeneralSection();

        self::assertSame(['sender_name'], array_column($this->state('test_wizard')['settings'], 'key'));
    }

    /**
     * A setting the environment fixes for a website is locked there, with a reason, and the website reports the
     * fixed value; the default scope and the website's store view stay free, as the platform's own check says, and a
     * value stored for that store view is the one it reads
     *
     * @return void
     */
    #[AppIsolation(true)]
    public function testWebsiteLockLeavesItsStoreViewsFree(): void
    {
        [$websiteId, $storeId, $storeScope, $websiteScope] = $this->mainScopes();
        $this->writer()->save(self::STORE_NAME, 'Stored shop', ScopeInterface::SCOPE_WEBSITES, $websiteId);
        $this->writer()->save(self::STORE_NAME, 'Store view shop', ScopeInterface::SCOPE_STORES, $storeId);
        $_ENV[self::WEBSITE_ENV_LOCK] = 'Locked shop';
        $this->reinitConfig();

        $storeName = $this->setting($this->state('test_wizard'), 'store_name');
        $locks = (array) $storeName['locks'];

        $reason = $locks[$websiteScope] ?? null;
        self::assertIsString($reason);
        self::assertNotSame('', trim($reason));
        self::assertSame('Locked shop', $this->values($storeName)[$websiteScope] ?? null);
        self::assertArrayNotHasKey('default', $locks);
        self::assertArrayNotHasKey($storeScope, $locks);
        self::assertFalse($this->checker()->isReadOnly(self::STORE_NAME, ScopeInterface::SCOPE_STORES, 'default'));
        self::assertSame('Store view shop', $this->values($storeName)[$storeScope] ?? null);
        self::assertSame(
            'Store view shop',
            $this->scopeConfig()->getValue(self::STORE_NAME, ScopeInterface::SCOPE_STORES, 'default')
        );
    }

    /**
     * A setting the environment fixes at the default scope is locked at every scope the wizard offers, as the
     * configuration page refuses it everywhere, though the platform's check for a single store view alone says free
     *
     * @return void
     */
    #[AppIsolation(true)]
    public function testDefaultLockFixesEveryScope(): void
    {
        $_ENV[self::DEFAULT_ENV_LOCK] = 'Locked everywhere';
        $this->reinitConfig();

        $state = $this->state('test_wizard');
        $locks = (array) $this->setting($state, 'store_name')['locks'];

        self::assertSame(array_column($state['scopes'], 'id'), array_keys($locks));
        self::assertTrue($this->checker()->isReadOnly(self::STORE_NAME, 'default'));
        self::assertFalse($this->checker()->isReadOnly(self::STORE_NAME, ScopeInterface::SCOPE_STORES, 'default'));
        self::assertSame('Locked everywhere', $this->values($this->setting($state, 'store_name'))['default'] ?? null);
    }

    /**
     * A wizard with an unusable setting fails, naming the wizard and the setting, and the other wizards still answer
     *
     * @return void
     */
    public function testBrokenWizardLeavesTheOthersWorking(): void
    {
        try {
            $this->state('broken_wizard');
            self::fail('A wizard with an unusable setting was answered.');
        } catch (InvalidDeclarationException $refusal) {
            self::assertSame(InvalidDeclarationException::REASON_PATH, $refusal->getReason());
            self::assertStringContainsString('"broken_wizard"', $refusal->getMessage());
            self::assertStringContainsString('"store_name"', $refusal->getMessage());
        }

        self::assertNotSame([], $this->state('test_wizard')['settings']);
        self::assertNotSame([], $this->state('other_wizard')['settings']);
    }

    /**
     * Read a wizard's state through a state built by the container over the declared wizards
     *
     * @param string $wizardId
     * @return State
     */
    private function state(string $wizardId): array
    {
        $state = $this->objectManager()->create(WizardStateInterface::class);
        self::assertInstanceOf(WizardStateInterface::class, $state);

        return $state->forWizard($wizardId);
    }

    /**
     * Find one setting of a state
     *
     * @param State $state
     * @param string $key
     * @return Setting
     */
    private function setting(array $state, string $key): array
    {
        foreach ($state['settings'] as $setting) {
            if ($setting['key'] === $key) {
                return $setting;
            }
        }
        self::fail(sprintf('The state has no setting "%s".', $key));
    }

    /**
     * Read the values of a setting as an array, whether or not it is empty
     *
     * @param Setting $setting
     * @return array<mixed>
     */
    private function values(array $setting): array
    {
        return (array) $setting['values'];
    }

    /**
     * Take the general section's rule away from the signed-in administrator's role
     *
     * @return void
     */
    private function denyTheGeneralSection(): void
    {
        $locator = $this->objectManager()->get(RoleLocator::class);
        self::assertInstanceOf(RoleLocator::class, $locator);
        $roleId = $locator->getAclRoleId();
        self::assertIsScalar($roleId, 'No administrator is signed in.');
        $role = (string) $roleId;

        $builder = $this->objectManager()->get(AclBuilder::class);
        self::assertInstanceOf(AclBuilder::class, $builder);
        $acl = $builder->getAcl();
        $acl->deny($role, self::GENERAL_SECTION_RULE);

        self::assertFalse($acl->isAllowed($role, self::GENERAL_SECTION_RULE));
        self::assertTrue($acl->isAllowed($role, 'Magento_Config::trans_email'));
    }

    /**
     * Get the ids of the main website and its default store view, and their scope ids
     *
     * @return array{int, int, string, string}
     */
    private function mainScopes(): array
    {
        $storeManager = $this->objectManager()->get(StoreManagerInterface::class);
        self::assertInstanceOf(StoreManagerInterface::class, $storeManager);
        $websiteId = (int) $storeManager->getWebsite('base')->getId();
        $storeId = (int) $storeManager->getStore('default')->getId();

        return [$websiteId, $storeId, 'store:' . $storeId, 'website:' . $websiteId];
    }

    /**
     * Get the platform's check of what the deployment configuration fixes
     *
     * @return SettingChecker
     */
    private function checker(): SettingChecker
    {
        $checker = $this->objectManager()->get(SettingChecker::class);
        self::assertInstanceOf(SettingChecker::class, $checker);

        return $checker;
    }

    /**
     * Get the config the store reads
     *
     * @return ScopeConfigInterface
     */
    private function scopeConfig(): ScopeConfigInterface
    {
        $config = $this->objectManager()->get(ScopeConfigInterface::class);
        self::assertInstanceOf(ScopeConfigInterface::class, $config);

        return $config;
    }

    /**
     * Get the writer of stored config values
     *
     * @return WriterInterface
     */
    private function writer(): WriterInterface
    {
        $writer = $this->objectManager()->get(WriterInterface::class);
        self::assertInstanceOf(WriterInterface::class, $writer);

        return $writer;
    }

    /**
     * Read the config again, so a value the environment fixes is seen
     *
     * @return void
     */
    private function reinitConfig(): void
    {
        $config = $this->objectManager()->get(ReinitableConfigInterface::class);
        self::assertInstanceOf(ReinitableConfigInterface::class, $config);
        $config->reinit();
    }

    /**
     * Get the test framework's object manager
     *
     * @return ObjectManager
     */
    private function objectManager(): ObjectManager
    {
        $objectManager = Bootstrap::getObjectManager();
        self::assertInstanceOf(ObjectManager::class, $objectManager);

        return $objectManager;
    }
}
