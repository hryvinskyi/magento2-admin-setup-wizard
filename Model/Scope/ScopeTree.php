<?php
/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

declare(strict_types=1);

namespace Hryvinskyi\AdminSetupWizard\Model\Scope;

use Hryvinskyi\AdminSetupWizard\Api\Data\ScopeType;
use Hryvinskyi\AdminSetupWizard\Api\ScopeTreeInterface;
use Magento\Framework\UrlInterface;
use Magento\Store\Api\Data\StoreInterface;
use Magento\Store\Api\Data\WebsiteInterface;
use Magento\Store\Model\ResourceModel\Store\CollectionFactory as StoreCollectionFactory;
use Magento\Store\Model\ResourceModel\Website\CollectionFactory as WebsiteCollectionFactory;
use Magento\Store\Model\Store;
use Magento\Store\Model\Website;

/**
 * Reads the scope tree from the websites and store views, each in its sort order, then by name, and keeps the levels
 * a reach offers
 *
 * The collections leave the admin website and the admin store out. The default scope is named as the configuration
 * page names it, in the admin user's language, since the scope tree is a document the browser shows as it is.
 *
 * @phpstan-import-type Scope from ScopeTreeInterface
 */
class ScopeTree implements ScopeTreeInterface
{
    /**
     * The host of an absolute URL: after the scheme and any user information, up to the port, path, query or
     * fragment; a bracketed IPv6 address is kept whole. A placeholder such as `{{unsecure_base_url}}` has none.
     */
    private const HOST_PATTERN = '#^[a-z][a-z0-9+.\-]*://(?:[^/?\#@]*@)?(\[[^\]/]+\]|[^/?\#:\[\]]+)#i';

    /**
     * @param WebsiteCollectionFactory $websiteCollectionFactory Lists websites without the admin website
     * @param StoreCollectionFactory $storeCollectionFactory Lists store views without the admin store
     */
    public function __construct(
        private readonly WebsiteCollectionFactory $websiteCollectionFactory,
        private readonly StoreCollectionFactory $storeCollectionFactory
    ) {
    }

    /**
     * @inheritDoc
     */
    public function forReach(ScopeType $reach): array
    {
        $scopes = [[
            'id' => self::DEFAULT_SCOPE,
            'type' => ScopeType::Default->value,
            'name' => (string) __('Default Config'),
            'code' => '',
            'parent' => null,
        ]];
        if (!$reach->reaches(ScopeType::Website)) {
            return $scopes;
        }
        $storesByWebsite = $reach->reaches(ScopeType::Store) ? $this->storesByWebsite() : [];
        foreach ($this->websiteCollectionFactory->create()->getItems() as $website) {
            if (!$website instanceof WebsiteInterface) {
                continue;
            }
            $websiteId = self::WEBSITE_PREFIX . (int) $website->getId();
            $scopes[] = $this->website($website, $websiteId);
            foreach ($storesByWebsite[(int) $website->getId()] ?? [] as $store) {
                $scopes[] = [
                    'id' => self::STORE_PREFIX . (int) $store->getId(),
                    'type' => ScopeType::Store->value,
                    'name' => (string) $store->getName(),
                    'code' => (string) $store->getCode(),
                    'parent' => $websiteId,
                ];
            }
        }

        return $scopes;
    }

    /**
     * Read the store views, grouped by the id of their website, each group in sort order
     *
     * @return array<int, list<StoreInterface>>
     */
    private function storesByWebsite(): array
    {
        $storesByWebsite = [];
        foreach ($this->storeCollectionFactory->create()->getItems() as $store) {
            if ($store instanceof StoreInterface) {
                $storesByWebsite[(int) $store->getWebsiteId()][] = $store;
            }
        }

        return $storesByWebsite;
    }

    /**
     * Describe a website's scope
     *
     * @param WebsiteInterface $website
     * @param string $scopeId
     * @return Scope
     */
    private function website(WebsiteInterface $website, string $scopeId): array
    {
        $scope = [
            'id' => $scopeId,
            'type' => ScopeType::Website->value,
            'name' => (string) $website->getName(),
            'code' => (string) $website->getCode(),
            'parent' => self::DEFAULT_SCOPE,
        ];
        $domain = $this->domain($website);
        if ($domain !== null) {
            $scope['domain'] = $domain;
        }

        return $scope;
    }

    /**
     * Read the host of a website's default store view's base URL
     *
     * @param WebsiteInterface $website
     * @return string|null Null when the website has no default store view or its base URL names no host
     */
    private function domain(WebsiteInterface $website): ?string
    {
        $store = $website instanceof Website ? $website->getDefaultStore() : null;
        if (!$store instanceof Store) {
            return null;
        }
        $baseUrl = (string) $store->getBaseUrl(UrlInterface::URL_TYPE_WEB);

        return preg_match(self::HOST_PATTERN, $baseUrl, $parts) === 1 ? strtolower($parts[1]) : null;
    }
}
