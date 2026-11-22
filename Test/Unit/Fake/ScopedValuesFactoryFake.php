<?php
/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

declare(strict_types=1);

namespace Hryvinskyi\AdminSetupWizard\Test\Unit\Fake;

use Hryvinskyi\AdminSetupWizard\Api\Data\ScopedValuesInterface;
use Hryvinskyi\AdminSetupWizard\Api\ScopedValuesFactoryInterface;
use Hryvinskyi\AdminSetupWizard\Model\Setting\ScopedValues;

/**
 * Creates real scoped values without an object manager
 */
class ScopedValuesFactoryFake implements ScopedValuesFactoryInterface
{
    /**
     * @inheritDoc
     */
    public function create(array $scopes, array $stored, array $builtIn, array $locks): ScopedValuesInterface
    {
        return new ScopedValues($scopes, $stored, $builtIn, $locks);
    }
}
