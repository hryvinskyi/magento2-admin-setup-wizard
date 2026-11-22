<?php
/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

declare(strict_types=1);

namespace Hryvinskyi\AdminSetupWizard\Model\Setting;

use Hryvinskyi\AdminSetupWizard\Api\Exception\InvalidDeclarationException;
use Hryvinskyi\AdminSetupWizard\Api\SettingFieldsInterface;
use Hryvinskyi\AdminSetupWizard\Api\SettingFieldsPoolInterface;

/**
 * The field handlers registered in the `fields` argument in `di.xml` under a wizard id and a setting key, and the one
 * every other setting is stored by
 *
 * An item is checked when its setting is asked for: one that is not a handler, or a wizard's items that are not an
 * array, fail that wizard alone, naming it.
 */
class SettingFieldsPool implements SettingFieldsPoolInterface
{
    /**
     * @param SettingFieldsInterface $onePath Stores a setting under its descriptor's one path
     * @param array<mixed> $fields Handlers keyed by setting key, keyed by wizard id
     */
    public function __construct(
        private readonly SettingFieldsInterface $onePath,
        private readonly array $fields = []
    ) {
    }

    /**
     * @inheritDoc
     */
    public function get(string $wizardId, string $key): SettingFieldsInterface
    {
        $wizardFields = $this->fields[$wizardId] ?? [];
        if (!is_array($wizardFields)) {
            throw new InvalidDeclarationException(
                InvalidDeclarationException::REASON_FIELDS_REGISTRATION,
                sprintf(
                    'The field handlers of the wizard "%s" are declared as something other than an array.',
                    $wizardId
                )
            );
        }
        if (!array_key_exists($key, $wizardFields)) {
            return $this->onePath;
        }
        $handler = $wizardFields[$key];
        if (!$handler instanceof SettingFieldsInterface) {
            throw new InvalidDeclarationException(
                InvalidDeclarationException::REASON_FIELDS_REGISTRATION,
                sprintf(
                    'The field handler of the setting "%s" of the wizard "%s" must implement %s.',
                    $key,
                    $wizardId,
                    SettingFieldsInterface::class
                )
            );
        }

        return $handler;
    }
}
