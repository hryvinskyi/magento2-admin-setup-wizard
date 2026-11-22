<?php
/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

declare(strict_types=1);

namespace Hryvinskyi\AdminSetupWizard\Api;

use Hryvinskyi\AdminSetupWizard\Api\Data\SettingDescriptorInterface;
use Hryvinskyi\AdminSetupWizard\Api\Exception\InvalidSettingValueException;

/**
 * How one kind of setting travels between the stored config value and the browser
 *
 * A kind turns a stored raw value into the value the browser shows, and a value the browser sends into the raw value
 * to store, refusing a value the setting does not take: every save goes through it, so the server never relies on
 * the browser's own checks. A kind may keep a stored value on the server, as a secret does: the browser then learns
 * only what the kind presents.
 *
 * @phpstan-type WireValue bool|string|array<string, bool|string>
 * @api
 */
interface SettingKindInterface
{
    /**
     * Get the code descriptors name the kind by
     *
     * @return string
     */
    public function getCode(): string;

    /**
     * Turn a stored raw value into the value the browser shows
     *
     * @param string|null $stored The raw stored value; null when nothing is stored
     * @return WireValue
     */
    public function present(?string $stored): bool|string|array;

    /**
     * Turn a value the browser sent into the raw value to store
     *
     * @param SettingDescriptorInterface $setting The setting the value is for
     * @param mixed $wire The value as the browser sent it, of whatever type the request carried
     * @return string
     * @throws InvalidSettingValueException When the value has the wrong type or is not a value the setting takes
     */
    public function toStored(SettingDescriptorInterface $setting, mixed $wire): string;
}
