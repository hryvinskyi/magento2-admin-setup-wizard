<?php
/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

declare(strict_types=1);

namespace Hryvinskyi\AdminSetupWizard\Model\Config;

use Hryvinskyi\AdminSetupWizard\Api\ConfigFieldLookupInterface;
use Hryvinskyi\AdminSetupWizard\Api\SettingLocksInterface;
use Magento\Config\Model\Config\Reader\Source\Deployed\SettingChecker;
use Magento\Config\Model\Config\Structure\ElementVisibilityInterface;
use Magento\Framework\App\Config\ScopeConfigInterface;
use Magento\Store\Model\ScopeInterface;

/**
 * Asks the deployment configuration, scope by scope, which settings it fixes
 *
 * The check is the one the configuration page makes before it lets a field be changed:
 * - a setting fixed at the default scope, by an environment variable or the deployment configuration files, is fixed
 *   at every scope;
 * - otherwise a scope is fixed by an environment variable for that scope, or by the deployment configuration files
 *   for that scope or for the default scope.
 * A value fixed for a website does not fix the store views below it: the page lets them be changed, and a value
 * stored for a store view is the one that store view reads.
 *
 * Besides, the page lets nobody change a field its visibility rule hides or disables (the rule is asked by the
 * field's place on the page, as the page asks it), so such a field is fixed at every scope, for a reason of its own;
 * the deployment configuration's reason comes first where both apply.
 * A path the page has no field for is not fixed here: the wizard refuses such a setting as a declaration fault.
 *
 * The value reported is the one the store reads at the scope. The reason is worded here, in the admin user's language,
 * because the lock travels to the browser as part of a document it shows as it is.
 */
class SettingLocks implements SettingLocksInterface
{
    private const SCOPE_TYPES = [
        'default' => ScopeConfigInterface::SCOPE_TYPE_DEFAULT,
        'website' => ScopeInterface::SCOPE_WEBSITES,
        'store' => ScopeInterface::SCOPE_STORES,
    ];

    /**
     * @param SettingChecker $settingChecker
     * @param ScopeConfigInterface $scopeConfig
     * @param ElementVisibilityInterface $visibility The configuration page's rule for hidden and disabled fields
     * @param ConfigFieldLookupInterface $fields
     */
    public function __construct(
        private readonly SettingChecker $settingChecker,
        private readonly ScopeConfigInterface $scopeConfig,
        private readonly ElementVisibilityInterface $visibility,
        private readonly ConfigFieldLookupInterface $fields
    ) {
    }

    /**
     * @inheritDoc
     */
    public function read(array $paths, array $scopes): array
    {
        $deployed = (string) __('This setting is fixed in the deployment configuration and cannot be changed here.');
        $concealed = (string) __('The configuration page does not let this setting be changed in this installation.');
        $locks = [];
        foreach ($paths as $path) {
            $fixedEverywhere = $this->settingChecker->isReadOnly($path, ScopeConfigInterface::SCOPE_TYPE_DEFAULT);
            $pageLocked = $this->isConcealed($path);
            foreach ($scopes as $scope) {
                $scopeType = self::SCOPE_TYPES[$scope['type']];
                $scopeCode = $scope['type'] === 'default' ? null : $scope['code'];
                $deployedHere = $fixedEverywhere
                    || $this->settingChecker->isReadOnly($path, $scopeType, $scopeCode);
                if (!$deployedHere && !$pageLocked) {
                    continue;
                }
                $value = $this->scopeConfig->getValue($path, $scopeType, $scopeCode);
                $locks[$path][$scope['id']] = [
                    'message' => $deployedHere ? $deployed : $concealed,
                    'value' => is_scalar($value) ? (string) $value : null,
                ];
            }
        }

        return $locks;
    }

    /**
     * Whether the configuration page's visibility rule hides or disables the field stored under a path
     *
     * @param string $path
     * @return bool False when the page has no field for the path
     */
    private function isConcealed(string $path): bool
    {
        $field = $this->fields->find($path);
        if ($field === null) {
            return false;
        }
        $pagePath = $field->getPath();

        return $this->visibility->isHidden($pagePath) || $this->visibility->isDisabled($pagePath);
    }
}
