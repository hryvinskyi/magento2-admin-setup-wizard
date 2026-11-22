<?php
/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

declare(strict_types=1);

namespace Hryvinskyi\AdminSetupWizard\Test\Unit\Fake;

use Hryvinskyi\AdminSetupWizard\Api\Data\SettingDescriptorInterface;
use Hryvinskyi\AdminSetupWizard\Api\SettingDescriptorFactoryInterface;
use Hryvinskyi\AdminSetupWizard\Model\Setting\SettingDescriptor;

/**
 * Creates real setting descriptions without an object manager
 */
class SettingDescriptorFactoryFake implements SettingDescriptorFactoryInterface
{
    /**
     * @inheritDoc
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
    ): SettingDescriptorInterface {
        return new SettingDescriptor($key, $path, $kind, $step, $pattern, $caseInsensitive, $min, $max);
    }
}
