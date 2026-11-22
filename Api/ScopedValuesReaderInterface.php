<?php
/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

declare(strict_types=1);

namespace Hryvinskyi\AdminSetupWizard\Api;

use Hryvinskyi\AdminSetupWizard\Api\Data\ScopedValuesInterface;
use Hryvinskyi\AdminSetupWizard\Api\Data\ScopeType;

/**
 * Reads, in one pass, what is stored, shipped and fixed for config paths across the scopes a reach offers
 *
 * @api
 */
interface ScopedValuesReaderInterface
{
    /**
     * Read the values of config paths
     *
     * @param list<string> $paths
     * @param ScopeType $reach The reach of the wizard the values are read for: the tree holds only the scopes it
     *     offers
     * @return ScopedValuesInterface
     */
    public function read(array $paths, ScopeType $reach): ScopedValuesInterface;
}
