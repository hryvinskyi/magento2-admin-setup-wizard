<?php
/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

declare(strict_types=1);

namespace Hryvinskyi\AdminSetupWizard\Api;

use Hryvinskyi\AdminSetupWizard\Api\Data\SettingDescriptorInterface;
use Hryvinskyi\AdminSetupWizard\Api\Exception\InvalidDeclarationException;

/**
 * Creates setting descriptions; the settings registry builds every description through it
 *
 * @api
 */
interface SettingDescriptorFactoryInterface
{
    /**
     * Create a setting description
     *
     * @param string $key
     * @param string $path
     * @param string $kind
     * @param string $step
     * @param string|null $pattern
     * @param bool $caseInsensitive
     * @param int|null $min
     * @param int|null $max
     * @return SettingDescriptorInterface
     * @throws InvalidDeclarationException When a value breaks a rule SettingDescriptorInterface states
     */
    public function create(
        string $key,
        string $path,
        string $kind,
        string $step,
        ?string $pattern = null,
        bool $caseInsensitive = false,
        ?int $min = null,
        ?int $max = null
    ): SettingDescriptorInterface;
}
