<?php
/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

declare(strict_types=1);

namespace Hryvinskyi\AdminSetupWizard\Model\Setting;

use Hryvinskyi\AdminSetupWizard\Api\Exception\InvalidDeclarationException;
use Hryvinskyi\AdminSetupWizard\Api\SettingKindInterface;
use Hryvinskyi\AdminSetupWizard\Api\SettingKindsInterface;

/**
 * The setting kinds registered in the `kinds` argument in `di.xml`, each under its own code
 *
 * An item is checked when its code is asked for: one that is not a kind, or that is registered under a key other
 * than its code, fails the wizards whose settings name that code, and no other.
 */
class SettingKinds implements SettingKindsInterface
{
    /**
     * @param array<mixed> $kinds Each kind, keyed by its code
     */
    public function __construct(
        private readonly array $kinds = []
    ) {
    }

    /**
     * @inheritDoc
     */
    public function get(string $code): SettingKindInterface
    {
        if (!array_key_exists($code, $this->kinds)) {
            throw new InvalidDeclarationException(
                InvalidDeclarationException::REASON_KIND,
                sprintf('No setting kind is registered under "%s".', $code)
            );
        }
        $kind = $this->kinds[$code];
        if (!$kind instanceof SettingKindInterface) {
            throw new InvalidDeclarationException(
                InvalidDeclarationException::REASON_KIND_REGISTRATION,
                sprintf('The setting kind "%s" must implement %s.', $code, SettingKindInterface::class)
            );
        }
        if ($kind->getCode() !== $code) {
            throw new InvalidDeclarationException(
                InvalidDeclarationException::REASON_KIND_REGISTRATION,
                sprintf(
                    'The setting kind "%s" is registered under "%s"; register it under its code.',
                    $kind->getCode(),
                    $code
                )
            );
        }

        return $kind;
    }
}
