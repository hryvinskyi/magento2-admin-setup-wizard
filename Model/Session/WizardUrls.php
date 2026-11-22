<?php
/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

declare(strict_types=1);

namespace Hryvinskyi\AdminSetupWizard\Model\Session;

use Hryvinskyi\AdminSetupWizard\Api\Data\WizardDefinitionInterface;
use Hryvinskyi\AdminSetupWizard\Api\ScopeIdFactoryInterface;
use Hryvinskyi\AdminSetupWizard\Api\WizardUrlsInterface;
use Magento\Backend\Model\UrlInterface;

/**
 * Builds every address with the admin's URL builder, so each carries the secret key when the admin uses one, except
 * the session's, which is built without it
 *
 * Whether the admin's URL builder adds the secret key is a switch it keeps between calls, and an address it has built
 * before is answered from its cache without the switch being set again, so a key could follow from whatever address
 * was built last. Each address is therefore built with the switch set for it: on for every address, off for the
 * session's alone and on again after it, which is the builder's own default (the key is then added exactly when the
 * admin's configuration asks for keys).
 */
class WizardUrls implements WizardUrlsInterface
{
    /**
     * The configuration page's route; the section goes in its `section` parameter
     */
    private const CONFIG_ROUTE = 'adminhtml/system_config/edit';

    /**
     * The parameter that names a scope of each level below the default scope, as the configuration page's scope
     * switcher passes it
     */
    private const SCOPE_PARAMS = ['website' => 'website', 'store' => 'store'];

    /**
     * @param UrlInterface $urlBuilder
     * @param ScopeIdFactoryInterface $scopeIds
     */
    public function __construct(
        private readonly UrlInterface $urlBuilder,
        private readonly ScopeIdFactoryInterface $scopeIds
    ) {
    }

    /**
     * @inheritDoc
     */
    public function getRequestEndpoints(WizardDefinitionInterface $wizard, array $itemRoutes): array
    {
        $wizardParam = [self::WIZARD_PARAM => $wizard->getId()];
        $itemEndpoints = [];
        foreach ($itemRoutes as $itemId => $routes) {
            $addresses = [];
            foreach ($routes as $name => $route) {
                $addresses[$name] = $this->keyed($route, []);
            }
            $itemEndpoints[$itemId] = $addresses === [] ? (object) [] : $addresses;
        }

        return [
            'save' => $this->keyed(self::ROUTE . 'save', $wizardParam),
            'session' => $this->withoutKey(self::ROUTE . 'session', $wizardParam),
            'items' => $itemEndpoints === [] ? (object) [] : $itemEndpoints,
        ];
    }

    /**
     * @inheritDoc
     */
    public function getLinks(WizardDefinitionInterface $wizard, array $scopes): array
    {
        $advanced = [];
        $close = [];
        foreach ($scopes as $scope) {
            $scopeParams = $this->scopeParams($scope['id']);
            $advanced[$scope['id']] = $this->keyed(
                self::CONFIG_ROUTE,
                ['section' => $wizard->getConfigSection()] + $scopeParams
            );
            $close[$scope['id']] = $this->keyed($wizard->getCloseRoute(), $scopeParams);
        }

        return ['advanced' => $advanced, 'close' => $close];
    }

    /**
     * Build an address that carries the secret key when the admin's configuration asks for keys
     *
     * @param string $route
     * @param array<string,string|int> $params
     * @return string
     */
    private function keyed(string $route, array $params): string
    {
        $this->urlBuilder->turnOnSecretKey();

        return $this->urlBuilder->getUrl($route, $params);
    }

    /**
     * Build an address without the secret key, leaving the builder adding keys again afterwards
     *
     * @param string $route
     * @param array<string,string|int> $params
     * @return string
     */
    private function withoutKey(string $route, array $params): string
    {
        $this->urlBuilder->turnOffSecretKey();
        try {
            return $this->urlBuilder->getUrl($route, $params + ['_nosecret' => true]);
        } finally {
            $this->urlBuilder->turnOnSecretKey();
        }
    }

    /**
     * Get the parameters that name a scope in an admin address: none for the default scope
     *
     * @param string $scopeId
     * @return array<string, int>
     * @throws \InvalidArgumentException When the text is not a scope id
     */
    private function scopeParams(string $scopeId): array
    {
        $scope = $this->scopeIds->create($scopeId);
        $param = self::SCOPE_PARAMS[$scope->getType()->value] ?? null;

        return $param === null ? [] : [$param => $scope->getId()];
    }
}
