<?php
/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

declare(strict_types=1);

namespace Hryvinskyi\AdminSetupWizard\Model\Setting;

use Hryvinskyi\AdminSetupWizard\Api\Data\SettingDescriptorInterface;
use Hryvinskyi\AdminSetupWizard\Api\Data\SettingDescriptorInterfaceFactory;
use Hryvinskyi\AdminSetupWizard\Api\SettingDescriptorFactoryInterface;

/**
 * Creates setting descriptions through the factory Magento generates for SettingDescriptorInterface
 *
 * A null pattern or bound is left out of the arguments, so the description's own default of null applies whichever
 * object factory builds it: the compiled one does not pass a null argument on as it was given.
 */
class SettingDescriptorFactoryAdapter implements SettingDescriptorFactoryInterface
{
    /**
     * @param SettingDescriptorInterfaceFactory $descriptorFactory
     */
    public function __construct(
        private readonly SettingDescriptorInterfaceFactory $descriptorFactory
    ) {
    }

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
        $arguments = [
            'key' => $key,
            'path' => $path,
            'kind' => $kind,
            'step' => $step,
            'caseInsensitive' => $caseInsensitive,
        ];
        if ($pattern !== null) {
            $arguments['pattern'] = $pattern;
        }
        if ($min !== null) {
            $arguments['min'] = $min;
        }
        if ($max !== null) {
            $arguments['max'] = $max;
        }

        return $this->descriptorFactory->create($arguments);
    }
}
