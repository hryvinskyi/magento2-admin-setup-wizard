<?php
/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

declare(strict_types=1);

namespace Hryvinskyi\AdminSetupWizard\Model\Setting\Kind;

use Hryvinskyi\AdminSetupWizard\Api\Data\SettingDescriptorInterface;
use Hryvinskyi\AdminSetupWizard\Api\Exception\InvalidSettingValueException;
use Hryvinskyi\AdminSetupWizard\Api\SettingKindInterface;

/**
 * A yes/no setting: stored as `1` or `0`, shown as true or false
 *
 * Only a stored `1` is yes, as the storefront reads a flag; anything else, nothing stored included, is no.
 */
class FlagKind implements SettingKindInterface
{
    /**
     * @inheritDoc
     */
    public function getCode(): string
    {
        return 'flag';
    }

    /**
     * @inheritDoc
     */
    public function present(?string $stored): bool
    {
        return $stored === '1';
    }

    /**
     * @inheritDoc
     */
    public function toStored(SettingDescriptorInterface $setting, mixed $wire): string
    {
        if (!is_bool($wire)) {
            throw new InvalidSettingValueException(
                InvalidSettingValueException::REASON_TYPE,
                $setting->getKey(),
                sprintf('The setting "%s" takes true or false.', $setting->getKey())
            );
        }

        return $wire ? '1' : '0';
    }
}
