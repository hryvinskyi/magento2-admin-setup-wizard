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
 * A secret setting: the browser learns only whether one is set, never its value, stored or decrypted
 *
 * Presented as `{set: bool}` and nothing else, whatever is stored. A new secret is stored as sent, trimmed; an empty
 * one is refused, and so is one made only of asterisks, which the configuration page's encrypted field reads as "keep
 * the current secret" and would silently not store.
 */
class SecretKind implements SettingKindInterface
{
    private const OBSCURED_PATTERN = '/^\*+$/D';

    /**
     * @inheritDoc
     */
    public function getCode(): string
    {
        return 'secret';
    }

    /**
     * @inheritDoc
     *
     * @return array{set: bool}
     */
    public function present(?string $stored): array
    {
        return ['set' => $stored !== null && $stored !== ''];
    }

    /**
     * @inheritDoc
     */
    public function toStored(SettingDescriptorInterface $setting, mixed $wire): string
    {
        $key = $setting->getKey();
        $secret = is_string($wire) ? trim($wire) : '';
        if ($secret === '') {
            throw new InvalidSettingValueException(
                InvalidSettingValueException::REASON_EMPTY,
                $key,
                sprintf('The setting "%s" takes a secret that is not empty.', $key)
            );
        }
        if (preg_match(self::OBSCURED_PATTERN, $secret) === 1) {
            throw new InvalidSettingValueException(
                InvalidSettingValueException::REASON_OBSCURED,
                $key,
                sprintf('The setting "%s" cannot be a secret made only of asterisks.', $key)
            );
        }

        return $secret;
    }
}
