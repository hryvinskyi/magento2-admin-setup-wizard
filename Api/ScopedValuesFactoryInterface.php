<?php
/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

declare(strict_types=1);

namespace Hryvinskyi\AdminSetupWizard\Api;

use Hryvinskyi\AdminSetupWizard\Api\Data\ScopedValuesInterface;

/**
 * Creates a snapshot of stored, shipped and fixed values over a scope tree
 *
 * @phpstan-import-type Scope from ScopeTreeInterface
 * @phpstan-import-type Lock from SettingLocksInterface
 * @api
 */
interface ScopedValuesFactoryInterface
{
    /**
     * Create the snapshot
     *
     * @param list<Scope> $scopes The scope tree
     * @param array<string,array<string,string|null>> $stored Stored raw values keyed by path, then scope id
     * @param array<string,string|null> $builtIn Shipped raw values keyed by path
     * @param array<string,array<string,Lock>> $locks Fixed values keyed by path, then scope id
     * @return ScopedValuesInterface
     */
    public function create(array $scopes, array $stored, array $builtIn, array $locks): ScopedValuesInterface;
}
