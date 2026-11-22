<?php
/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

declare(strict_types=1);

namespace Hryvinskyi\AdminSetupWizard\Test\Integration\Scope;

use Hryvinskyi\AdminSetupWizard\Api\Data\ScopeType;
use Hryvinskyi\AdminSetupWizard\Api\ScopeTreeInterface;
use Magento\Store\Api\Data\StoreInterface;
use Magento\Store\Api\Data\WebsiteInterface;
use Magento\Store\Model\ScopeInterface;
use Magento\Store\Model\StoreManagerInterface;
use Magento\Store\Test\Fixture\Group as GroupFixture;
use Magento\Store\Test\Fixture\Store as StoreFixture;
use Magento\Store\Test\Fixture\Website as WebsiteFixture;
use Magento\TestFramework\Fixture\AppIsolation;
use Magento\TestFramework\Fixture\Config;
use Magento\TestFramework\Fixture\DataFixture;
use Magento\TestFramework\Fixture\DataFixtureStorageManager;
use Magento\TestFramework\Fixture\DbIsolation;
use Magento\TestFramework\Helper\Bootstrap;
use PHPUnit\Framework\TestCase;

/**
 * The scope tree read from the real websites and store views, with a second website and store view from a fixture:
 * the default scope first, each website followed by its store views, the admin website and store left out, and each
 * reach keeping the levels it offers
 *
 * @phpstan-import-type Scope from ScopeTreeInterface
 */
#[DbIsolation(false), AppIsolation(true)]
class ScopeTreeTest extends TestCase
{
    /**
     * A store reach offers the default scope, every website and every store view, each store view after its website
     *
     * @return void
     */
    #[
        DataFixture(WebsiteFixture::class, as: 'second_website'),
        DataFixture(GroupFixture::class, ['website_id' => '$second_website.id$'], 'second_group'),
        DataFixture(StoreFixture::class, ['store_group_id' => '$second_group.id$'], 'second_store')
    ]
    public function testStoreReachOffersEveryLevel(): void
    {
        [$websiteId, $storeId] = $this->secondScopes();
        $scopes = $this->tree()->forReach(ScopeType::Store);
        $ids = array_column($scopes, 'id');
        $byId = array_column($scopes, null, 'id');

        self::assertSame('default', $ids[0]);
        self::assertNull($scopes[0]['parent']);
        self::assertSame('', $scopes[0]['code']);
        self::assertArrayHasKey($websiteId, $byId);
        self::assertArrayHasKey($storeId, $byId);
        self::assertSame('website', $byId[$websiteId]['type']);
        self::assertSame('default', $byId[$websiteId]['parent']);
        self::assertSame('store', $byId[$storeId]['type']);
        self::assertSame($websiteId, $byId[$storeId]['parent']);
        self::assertGreaterThan(array_search($websiteId, $ids, true), array_search($storeId, $ids, true));
        self::assertNotContains('website:0', $ids);
        self::assertNotContains('store:0', $ids);
        $main = $this->mainScopes();
        self::assertContains($main[0], $ids);
        self::assertContains($main[1], $ids);
        $this->assertStoreViewsFollowTheirWebsite($scopes);
    }

    /**
     * A website reach offers the default scope and the websites only
     *
     * @return void
     */
    #[
        DataFixture(WebsiteFixture::class, as: 'second_website'),
        DataFixture(GroupFixture::class, ['website_id' => '$second_website.id$'], 'second_group'),
        DataFixture(StoreFixture::class, ['store_group_id' => '$second_group.id$'], 'second_store')
    ]
    public function testWebsiteReachLeavesStoreViewsOut(): void
    {
        [$websiteId] = $this->secondScopes();
        $scopes = $this->tree()->forReach(ScopeType::Website);

        self::assertSame(['default', 'website'], array_values(array_unique(array_column($scopes, 'type'))));
        self::assertContains($websiteId, array_column($scopes, 'id'));
    }

    /**
     * A default reach offers the default scope alone
     *
     * @return void
     */
    public function testDefaultReachOffersTheDefaultScopeAlone(): void
    {
        self::assertSame(['default'], array_column($this->tree()->forReach(ScopeType::Default), 'id'));
    }

    /**
     * A website names the host of its default store view's base URL, in lower case, without port or path
     *
     * The website reads that store view from its own store collection, a fresh instance with no base URL cached, so
     * the configured URL is seen without resetting any store.
     *
     * @return void
     */
    #[
        Config('web/unsecure/base_url', 'http://Shop.Example.Test:8080/shop/', ScopeInterface::SCOPE_STORE, 'default'),
        Config('web/secure/base_url', 'https://Shop.Example.Test:8443/shop/', ScopeInterface::SCOPE_STORE, 'default')
    ]
    public function testWebsiteNamesItsDomain(): void
    {
        $websites = array_column($this->tree()->forReach(ScopeType::Website), null, 'id');

        self::assertSame('shop.example.test', $websites[$this->mainScopes()[0]]['domain'] ?? null);
    }

    /**
     * Assert that every store view comes after its own website and before the next website
     *
     * @param list<Scope> $scopes
     * @return void
     */
    private function assertStoreViewsFollowTheirWebsite(array $scopes): void
    {
        $currentWebsite = null;
        foreach ($scopes as $scope) {
            if ($scope['type'] === 'website') {
                $currentWebsite = $scope['id'];
                continue;
            }
            if ($scope['type'] === 'store') {
                self::assertSame($currentWebsite, $scope['parent'], $scope['id']);
            }
        }
    }

    /**
     * Get the scope ids of the fixture's website and store view
     *
     * @return array{string, string}
     */
    private function secondScopes(): array
    {
        $storage = DataFixtureStorageManager::getStorage();
        $website = $storage->get('second_website');
        $store = $storage->get('second_store');
        self::assertInstanceOf(WebsiteInterface::class, $website);
        self::assertInstanceOf(StoreInterface::class, $store);

        return ['website:' . $website->getId(), 'store:' . $store->getId()];
    }

    /**
     * Get the scope ids of the main website and its default store view
     *
     * @return array{string, string}
     */
    private function mainScopes(): array
    {
        $storeManager = $this->storeManager();

        return [
            'website:' . $storeManager->getWebsite('base')->getId(),
            'store:' . $storeManager->getStore('default')->getId(),
        ];
    }

    /**
     * Get the store manager from the container
     *
     * @return StoreManagerInterface
     */
    private function storeManager(): StoreManagerInterface
    {
        $storeManager = Bootstrap::getObjectManager()->get(StoreManagerInterface::class);
        self::assertInstanceOf(StoreManagerInterface::class, $storeManager);

        return $storeManager;
    }

    /**
     * Get the scope tree from the container
     *
     * @return ScopeTreeInterface
     */
    private function tree(): ScopeTreeInterface
    {
        $tree = Bootstrap::getObjectManager()->get(ScopeTreeInterface::class);
        self::assertInstanceOf(ScopeTreeInterface::class, $tree);

        return $tree;
    }
}
