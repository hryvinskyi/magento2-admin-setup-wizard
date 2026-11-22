<?php
/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

declare(strict_types=1);

namespace Hryvinskyi\AdminSetupWizard\Api\Data;

/**
 * A scope as a wizard names it: `default`, `website:<website id>` or `store:<store view id>`
 *
 * Well formed by construction; whether the website or store view exists is for the scope tree to say.
 *
 * @api
 */
interface ScopeIdInterface
{
    /**
     * Get the level of the scope
     *
     * @return ScopeType
     */
    public function getType(): ScopeType;

    /**
     * Get the id of the website or store view
     *
     * @return int The website or store view id; 0 for the default scope
     */
    public function getId(): int;

    /**
     * Get the scope id as a wizard writes it
     *
     * @return string
     */
    public function toString(): string;
}
