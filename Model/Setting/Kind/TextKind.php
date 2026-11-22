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
 * A setting whose value is free text
 *
 * Shown as the stored text, empty when nothing is stored; stored trimmed. A case-insensitive setting is stored in
 * capitals, as its own save does. A setting declared with a format pattern takes only text that matches it, checked
 * with the same PHP pattern the setting's own save uses, after the value is trimmed and, when case-insensitive, put in
 * capitals; empty text means "none" and is always taken.
 */
class TextKind implements SettingKindInterface
{
    /**
     * @inheritDoc
     */
    public function getCode(): string
    {
        return 'text';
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
                sprintf('The setting "%s" takes text.', $key)
            );
        }
        $value = trim($wire);
        if ($setting->isCaseInsensitive()) {
            $value = strtoupper($value);
        }
        $pattern = $setting->getPattern();
        if ($value !== '' && $pattern !== null && preg_match($pattern, $value) !== 1) {
            throw new InvalidSettingValueException(
                InvalidSettingValueException::REASON_FORMAT,
                $key,
                sprintf('"%s" is not in the format the setting "%s" takes.', $value, $key)
            );
        }

        return $value;
    }
}
