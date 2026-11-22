<?php
/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

declare(strict_types=1);

namespace Hryvinskyi\AdminSetupWizard\Model\Setting;

use Hryvinskyi\AdminSetupWizard\Api\BuiltInDefaultsInterface;
use Hryvinskyi\AdminSetupWizard\Api\Data\ScopedValuesInterface;
use Hryvinskyi\AdminSetupWizard\Api\Data\ScopeType;
use Hryvinskyi\AdminSetupWizard\Api\ScopedValuesFactoryInterface;
use Hryvinskyi\AdminSetupWizard\Api\ScopedValuesReaderInterface;
use Hryvinskyi\AdminSetupWizard\Api\ScopeTreeInterface;
use Hryvinskyi\AdminSetupWizard\Api\SettingLocksInterface;
use Hryvinskyi\AdminSetupWizard\Api\StoredSettingsInterface;

/**
 * Reads the scopes the reach offers, then the stored rows, the shipped values and the deployment configuration's
 * locks of the paths at those scopes
 */
class ScopedValuesReader implements ScopedValuesReaderInterface
{
    /**
     * @param ScopeTreeInterface $scopeTree
     * @param StoredSettingsInterface $storedSettings
     * @param BuiltInDefaultsInterface $builtInDefaults
     * @param SettingLocksInterface $settingLocks
     * @param ScopedValuesFactoryInterface $scopedValuesFactory
     */
    public function __construct(
        private readonly ScopeTreeInterface $scopeTree,
        private readonly StoredSettingsInterface $storedSettings,
        private readonly BuiltInDefaultsInterface $builtInDefaults,
        private readonly SettingLocksInterface $settingLocks,
        private readonly ScopedValuesFactoryInterface $scopedValuesFactory
    ) {
    }

    /**
     * @inheritDoc
     */
    public function read(array $paths, ScopeType $reach): ScopedValuesInterface
    {
        $scopes = $this->scopeTree->forReach($reach);

        return $this->scopedValuesFactory->create(
            $scopes,
            $this->storedSettings->read($paths),
            $this->builtInDefaults->read($paths),
            $this->settingLocks->read($paths, $scopes)
        );
    }
}
