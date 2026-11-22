<?php
/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

declare(strict_types=1);

namespace Hryvinskyi\AdminSetupWizard\Model\Setting;

use Hryvinskyi\AdminSetupWizard\Api\Data\ScopedValuesInterface;
use Hryvinskyi\AdminSetupWizard\Api\Data\ScopedValuesInterfaceFactory;
use Hryvinskyi\AdminSetupWizard\Api\ScopedValuesFactoryInterface;

/**
 * Creates scoped values through the factory Magento generates for ScopedValuesInterface
 */
class ScopedValuesFactoryAdapter implements ScopedValuesFactoryInterface
{
    /**
     * @param ScopedValuesInterfaceFactory $scopedValuesFactory
     */
    public function __construct(
        private readonly ScopedValuesInterfaceFactory $scopedValuesFactory
    ) {
    }

    /**
     * @inheritDoc
     */
    public function create(array $scopes, array $stored, array $builtIn, array $locks): ScopedValuesInterface
    {
        return $this->scopedValuesFactory->create([
            'scopes' => $scopes,
            'stored' => $stored,
            'builtIn' => $builtIn,
            'locks' => $locks,
        ]);
    }
}
