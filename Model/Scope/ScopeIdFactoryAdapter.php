<?php
/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

declare(strict_types=1);

namespace Hryvinskyi\AdminSetupWizard\Model\Scope;

use Hryvinskyi\AdminSetupWizard\Api\Data\ScopeIdInterface;
use Hryvinskyi\AdminSetupWizard\Api\Data\ScopeIdInterfaceFactory;
use Hryvinskyi\AdminSetupWizard\Api\ScopeIdFactoryInterface;

/**
 * Reads scope ids through the factory Magento generates for ScopeIdInterface
 */
class ScopeIdFactoryAdapter implements ScopeIdFactoryInterface
{
    /**
     * @param ScopeIdInterfaceFactory $scopeIdFactory
     */
    public function __construct(
        private readonly ScopeIdInterfaceFactory $scopeIdFactory
    ) {
    }

    /**
     * @inheritDoc
     */
    public function create(string $scopeId): ScopeIdInterface
    {
        return $this->scopeIdFactory->create(['value' => $scopeId]);
    }
}
