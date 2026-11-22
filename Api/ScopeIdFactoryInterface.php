<?php
/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

declare(strict_types=1);

namespace Hryvinskyi\AdminSetupWizard\Api;

use Hryvinskyi\AdminSetupWizard\Api\Data\ScopeIdInterface;
use Hryvinskyi\AdminSetupWizard\Api\Exception\InvalidScopeIdException;

/**
 * Reads a scope id from the text a wizard writes it as
 *
 * @api
 */
interface ScopeIdFactoryInterface
{
    /**
     * Read a scope id
     *
     * @param string $scopeId `default`, `website:<id>` or `store:<id>`
     * @return ScopeIdInterface
     * @throws InvalidScopeIdException When the text is not a scope id
     */
    public function create(string $scopeId): ScopeIdInterface;
}
