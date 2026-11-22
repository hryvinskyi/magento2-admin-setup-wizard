<?php
/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

declare(strict_types=1);

namespace Hryvinskyi\AdminSetupWizard\Test\Integration\Fixture;

use Hryvinskyi\AdminSetupWizard\Model\Config\SettingLocks;
use Hryvinskyi\AdminSetupWizard\Model\Item\DraftItems;
use Hryvinskyi\AdminSetupWizard\Model\Saving\ChangePlanner;
use Hryvinskyi\AdminSetupWizard\Model\Saving\WizardSaver;
use Hryvinskyi\AdminSetupWizard\Model\Session\WizardSession;
use Hryvinskyi\AdminSetupWizard\Model\Setting\ScopedValuesReader;
use Hryvinskyi\AdminSetupWizard\Model\Setting\SettingDescriptors;
use Hryvinskyi\AdminSetupWizard\Model\Setting\WizardState;
use Hryvinskyi\AdminSetupWizard\Model\Wizard\WizardAccess;
use Hryvinskyi\AdminSetupWizard\Model\Wizard\WizardDefinitions;
use Magento\Backend\Model\Authorization\RoleLocator;
use Magento\Framework\Acl\Builder as AclBuilder;
use Magento\Framework\App\Config\ReinitableConfigInterface;
use Magento\Framework\App\Config\ScopeConfigInterface;
use Magento\Framework\App\Request\Http as HttpRequest;
use Magento\Framework\App\Request\PathInfo;
use Magento\Framework\App\Response\Http as HttpResponse;
use Magento\Framework\Data\Form\FormKey;
use Magento\Store\Model\StoreManagerInterface;
use Magento\TestFramework\Helper\Bootstrap;
use Magento\TestFramework\ObjectManager;

/**
 * Declares the test wizards for an admin controller test by configuring the object manager, and takes them away again
 *
 * - `test_wizard` (every scope, under the Stores rule) edits the store's name and city from the general section, the
 *   general contact's name from the store email addresses section, and the admin session lifetime and the dashboard
 *   charts from the admin section; its draft item `test_item` lies under the dashboard's rule.
 * - `other_wizard` (the default scope alone, under the same rule) edits single-store mode and the dashboard charts.
 * - Both are titled "Set up the test feature" under the breadcrumbs "Stores" and "Test setup", and highlight the
 *   Stores menu item.
 *
 * Every service of this module that holds a registry is dropped from the object manager on the way in and out, so
 * the next one built sees the declarations in force.
 */
trait DeclaresTestWizards
{
    /**
     * Declare the test wizards, their settings and their draft item
     *
     * @return void
     */
    private function declareTestWizards(): void
    {
        $objectManager = $this->testObjectManager();
        $this->dropWizardServices();
        $definition = [
            'title' => 'Set up the test feature',
            'breadcrumbs' => ['Stores', 'Test setup'],
            'icon' => 'sliders',
            'acl_resource' => 'Magento_Backend::stores',
            'menu_id' => 'Magento_Backend::stores',
            'config_section' => 'general',
            'close_route' => 'adminhtml/dashboard/index',
        ];
        $objectManager->addSharedInstance(
            $objectManager->create(WizardDefinitions::class, ['definitions' => [
                'test_wizard' => $definition,
                'other_wizard' => ['config_section' => 'admin', 'reach' => 'default'] + $definition,
            ]]),
            WizardDefinitions::class
        );
        $text = static fn (string $path, string $step): array => ['path' => $path, 'kind' => 'text', 'step' => $step];
        $objectManager->addSharedInstance(
            $objectManager->create(SettingDescriptors::class, ['descriptors' => [
                'test_wizard' => [
                    'store_name' => $text('general/store_information/name', 'identity'),
                    'store_city' => $text('general/store_information/city', 'identity'),
                    'sender_name' => $text('trans_email/ident_general/name', 'contacts'),
                    'session_lifetime' => $text('admin/security/session_lifetime', 'admin'),
                    'charts' => ['path' => 'admin/dashboard/enable_charts', 'kind' => 'flag', 'step' => 'admin'],
                ],
                'other_wizard' => [
                    'single_store' => ['path' => 'general/single_store_mode/enabled', 'kind' => 'flag', 'step' => 'a'],
                    'charts' => ['path' => 'admin/dashboard/enable_charts', 'kind' => 'flag', 'step' => 'a'],
                ],
            ]]),
            SettingDescriptors::class
        );
        $objectManager->addSharedInstance(
            $objectManager->create(DraftItems::class, ['draftItems' => [
                'test_wizard' => ['test_item' => $objectManager->create(TestItemProvider::class)],
            ]]),
            DraftItems::class
        );
    }

    /**
     * Take the test wizards away, and rebuild the access list from the stored roles
     *
     * @return void
     */
    private function forgetTestWizards(): void
    {
        $objectManager = $this->testObjectManager();
        $this->dropWizardServices();
        $objectManager->removeSharedInstance(WizardDefinitions::class);
        $objectManager->removeSharedInstance(SettingDescriptors::class);
        $objectManager->removeSharedInstance(DraftItems::class);
        $acl = $objectManager->get(AclBuilder::class);
        self::assertInstanceOf(AclBuilder::class, $acl);
        $acl->resetRuntimeAcl();
    }

    /**
     * Drop every service of this module that holds a registry or the lock reader
     *
     * @return void
     */
    private function dropWizardServices(): void
    {
        $objectManager = $this->testObjectManager();
        foreach ([
            WizardAccess::class,
            ChangePlanner::class,
            WizardSaver::class,
            WizardState::class,
            WizardSession::class,
            ScopedValuesReader::class,
            SettingLocks::class,
        ] as $type) {
            $objectManager->removeSharedInstance($type);
        }
    }

    /**
     * Take an access rule away from the signed-in administrator's role
     *
     * @param string $rule
     * @return void
     */
    private function denyRule(string $rule): void
    {
        $locator = $this->testObjectManager()->get(RoleLocator::class);
        self::assertInstanceOf(RoleLocator::class, $locator);
        $roleId = $locator->getAclRoleId();
        self::assertIsScalar($roleId, 'No administrator is signed in.');
        $acl = $this->testObjectManager()->get(AclBuilder::class);
        self::assertInstanceOf(AclBuilder::class, $acl);
        $acl->getAcl()->deny((string) $roleId, $rule);
    }

    /**
     * Start a new request and a clean response, for a test that dispatches more than once
     *
     * The application keeps the one request object it was built with, so that object is emptied rather than replaced:
     * its method, parameters, query, body and route are cleared. Its path is set again by follow().
     *
     * @return void
     */
    private function newExchange(): void
    {
        $this->httpRequest()->_resetState();
        $response = $this->httpResponse();
        $response->clearHeaders();
        $response->setHttpResponseCode(200);
        $response->setBody('');
    }

    /**
     * Ask as the browser does: AJAX, with the form key in the query string and, on a POST, a JSON body
     *
     * @param string $method
     * @param string $body
     * @return void
     */
    private function askAsTheBrowser(string $method, string $body = ''): void
    {
        $request = $this->httpRequest();
        $request->setMethod($method);
        $request->setQueryValue('isAjax', 'true');
        $request->setQueryValue('form_key', $this->formKey());
        $request->setContent($body);
    }

    /**
     * Dispatch an admin path and decode its JSON answer
     *
     * @param string $path
     * @param int $status The status the answer must have
     * @return array<mixed>
     */
    private function answer(string $path, int $status): array
    {
        $this->follow($path);
        $response = $this->httpResponse();
        self::assertSame($status, $response->getHttpResponseCode(), (string) $response->getBody());
        $answer = json_decode((string) $response->getBody(), true);
        self::assertIsArray($answer, (string) $response->getBody());

        return $answer;
    }

    /**
     * Dispatch an admin path
     *
     * A request keeps the path it was first routed by, even when its address changes, so the path is worked out from
     * the new address here, as the platform works it out for an admin address (the admin's path processor leaves a
     * path under the admin's front name as it is).
     *
     * @param string $path As `backend/frontname/controller/action/...`
     * @return void
     */
    private function follow(string $path): void
    {
        $request = $this->httpRequest();
        $request->setRequestUri($path);
        $pathInfo = $this->testObjectManager()->get(PathInfo::class);
        self::assertInstanceOf(PathInfo::class, $pathInfo);
        $request->setPathInfo(
            $pathInfo->getPathInfo((string) $request->getRequestUri(), (string) $request->getBaseUrl())
        );
        $this->dispatch($path);
    }

    /**
     * Turn an absolute admin address into the path dispatched for it
     *
     * @param mixed $address
     * @return string
     */
    private function pathOf(mixed $address): string
    {
        self::assertIsString($address);
        $path = parse_url($address, PHP_URL_PATH);
        self::assertIsString($path, $address);

        return trim((string) preg_replace('#^.*?/index\.php/#', '', $path), '/');
    }

    /**
     * Get the session's form key
     *
     * @return string
     */
    private function formKey(): string
    {
        $formKey = $this->testObjectManager()->get(FormKey::class);
        self::assertInstanceOf(FormKey::class, $formKey);

        return $formKey->getFormKey();
    }

    /**
     * Read a value the store reads now, after the configuration is read again
     *
     * @param string $path
     * @param string $scopeType
     * @param string|null $scopeCode
     * @return mixed
     */
    private function storedValue(string $path, string $scopeType = 'default', ?string $scopeCode = null): mixed
    {
        $config = $this->testObjectManager()->get(ReinitableConfigInterface::class);
        self::assertInstanceOf(ReinitableConfigInterface::class, $config);
        $config->reinit();
        $scopeConfig = $this->testObjectManager()->get(ScopeConfigInterface::class);
        self::assertInstanceOf(ScopeConfigInterface::class, $scopeConfig);

        return $scopeConfig->getValue($path, $scopeType, $scopeCode);
    }

    /**
     * Get the default store view's id
     *
     * @return int
     */
    private function storeViewId(): int
    {
        $storeManager = $this->testObjectManager()->get(StoreManagerInterface::class);
        self::assertInstanceOf(StoreManagerInterface::class, $storeManager);

        return (int) $storeManager->getStore('default')->getId();
    }

    /**
     * Get the request
     *
     * @return HttpRequest
     */
    private function httpRequest(): HttpRequest
    {
        $request = $this->getRequest();
        self::assertInstanceOf(HttpRequest::class, $request);

        return $request;
    }

    /**
     * Get the response
     *
     * @return HttpResponse
     */
    private function httpResponse(): HttpResponse
    {
        $response = $this->getResponse();
        self::assertInstanceOf(HttpResponse::class, $response);

        return $response;
    }

    /**
     * Get the test framework's object manager
     *
     * @return ObjectManager
     */
    private function testObjectManager(): ObjectManager
    {
        $objectManager = Bootstrap::getObjectManager();
        self::assertInstanceOf(ObjectManager::class, $objectManager);

        return $objectManager;
    }
}
