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
 * A setting whose value is a whole number, travelling as text
 *
 * Shown as the stored text, empty when nothing is stored. A value is taken only when it is a whole number within the
 * setting's declared minimum and maximum, either of which may be left out, read the way the setting's own save reads
 * it (PHP's whole-number validation, so `+7` is 7 and `07` or `7.0` is refused); it is stored as that number.
 */
class NumberKind implements SettingKindInterface
{
    /**
     * @inheritDoc
     */
    public function getCode(): string
    {
        return 'number';
    }

    /**
     * @inheritDoc
     */
    public function present(?string $stored): string
    {
        return $stored ?? '';
    }

    /**
     * @inheritDoc
     */
    public function toStored(SettingDescriptorInterface $setting, mixed $wire): string
    {
        $key = $setting->getKey();
        if (!is_string($wire)) {
            throw new InvalidSettingValueException(
                InvalidSettingValueException::REASON_TYPE,
                $key,
                sprintf('The setting "%s" takes a whole number as text.', $key)
            );
        }
        $min = $setting->getMin();
        $max = $setting->getMax();
        $range = [];
        if ($min !== null) {
            $range['min_range'] = $min;
        }
        if ($max !== null) {
            $range['max_range'] = $max;
        }
        $number = filter_var(trim($wire), FILTER_VALIDATE_INT, ['options' => $range]);
        if (!is_int($number)) {
            throw new InvalidSettingValueException(
                InvalidSettingValueException::REASON_RANGE,
                $key,
                $this->refusal($key, $min, $max)
            );
        }

        return (string) $number;
    }

    /**
     * Say which numbers the setting takes
     *
     * @param string $key
     * @param int|null $min
     * @param int|null $max
     * @return string
     */
    private function refusal(string $key, ?int $min, ?int $max): string
    {
        if ($min !== null && $max !== null) {
            return sprintf('The setting "%s" takes a whole number from %d to %d.', $key, $min, $max);
        }
        if ($min !== null) {
            return sprintf('The setting "%s" takes a whole number of at least %d.', $key, $min);
        }
        if ($max !== null) {
            return sprintf('The setting "%s" takes a whole number of at most %d.', $key, $max);
        }

        return sprintf('The setting "%s" takes a whole number.', $key);
    }
}
