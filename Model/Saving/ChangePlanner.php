<?php
/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

declare(strict_types=1);

namespace Hryvinskyi\AdminSetupWizard\Model\Saving;

use Hryvinskyi\AdminSetupWizard\Api\ConfigFieldPathInterface;
use Hryvinskyi\AdminSetupWizard\Api\ConfigGroupsBuilderInterface;
use Hryvinskyi\AdminSetupWizard\Api\Data\ScopedValuesInterface;
use Hryvinskyi\AdminSetupWizard\Api\Data\ScopeIdInterface;
use Hryvinskyi\AdminSetupWizard\Api\Data\ScopeType;
use Hryvinskyi\AdminSetupWizard\Api\Data\SettingDescriptorInterface;
use Hryvinskyi\AdminSetupWizard\Api\Exception\InvalidDeclarationException;
use Hryvinskyi\AdminSetupWizard\Api\Exception\InvalidScopeIdException;
use Hryvinskyi\AdminSetupWizard\Api\Exception\InvalidSettingValueException;
use Hryvinskyi\AdminSetupWizard\Api\Exception\InvalidWizardRequestException;
use Hryvinskyi\AdminSetupWizard\Api\Exception\UnknownSettingException;
use Hryvinskyi\AdminSetupWizard\Api\Exception\UnknownWizardException;
use Hryvinskyi\AdminSetupWizard\Api\ScopedValuesReaderInterface;
use Hryvinskyi\AdminSetupWizard\Api\ScopeIdFactoryInterface;
use Hryvinskyi\AdminSetupWizard\Api\SettingAccessInterface;
use Hryvinskyi\AdminSetupWizard\Api\SettingDescriptorsInterface;
use Hryvinskyi\AdminSetupWizard\Api\SettingFieldsInterface;
use Hryvinskyi\AdminSetupWizard\Api\SettingFieldsPoolInterface;
use Hryvinskyi\AdminSetupWizard\Api\WizardAccessInterface;
use Hryvinskyi\AdminSetupWizard\Api\WizardDefinitionsInterface;

/**
 * Checks a save request against what the server itself knows — the wizard, its settings, the user's access, the scope
 * tree — and plans each change's configuration page fields
 *
 * The order of the checks:
 * - the wizard: declared, and open to the signed-in user;
 * - every change's shape (`scope`, `key` and `op` as text, `op` either `set` with a `value` or `inherit`), and no
 *   setting changed twice at one scope;
 * - every changed setting: declared for this wizard, and every path it is stored under in a configuration section the
 *   user may open — one setting the user may not change refuses the request, it is not skipped;
 * - every change's scope: a scope id, within the wizard's reach, in the scope tree, within the reach of every path of
 *   the setting; an `inherit` not at the default scope; a `set` value the setting's kind takes.
 * One read of the stored, shipped and fixed values serves every change. A setting's field handler may post only paths
 * the setting is stored under, so it can never reach a path the access and lock checks did not see.
 *
 * @phpstan-import-type Field from ConfigGroupsBuilderInterface
 * @phpstan-import-type PlannedChange from ChangePlannerInterface
 * @phpstan-type Change array{scope: string, key: string, op: 'set'|'inherit', value: mixed}
 * @phpstan-type Setting array{
 *     descriptor: SettingDescriptorInterface,
 *     handler: SettingFieldsInterface,
 *     reaches: array<string, ScopeType>
 * }
 */
class ChangePlanner implements ChangePlannerInterface
{
    /**
     * The operations a change may ask for
     */
    private const OPERATIONS = ['set' => 'set', 'inherit' => 'inherit'];

    /**
     * The rank of each level in saving order: the default scope first, then websites, then store views
     */
    private const SAVING_ORDER = ['default' => 0, 'website' => 1, 'store' => 2];

    /**
     * @param WizardDefinitionsInterface $definitions
     * @param WizardAccessInterface $wizardAccess
     * @param SettingDescriptorsInterface $descriptors
     * @param SettingFieldsPoolInterface $fields
     * @param SettingAccessInterface $settingAccess
     * @param ScopedValuesReaderInterface $valuesReader
     * @param ScopeIdFactoryInterface $scopeIds
     * @param ConfigFieldPathInterface $fieldPath
     */
    public function __construct(
        private readonly WizardDefinitionsInterface $definitions,
        private readonly WizardAccessInterface $wizardAccess,
        private readonly SettingDescriptorsInterface $descriptors,
        private readonly SettingFieldsPoolInterface $fields,
        private readonly SettingAccessInterface $settingAccess,
        private readonly ScopedValuesReaderInterface $valuesReader,
        private readonly ScopeIdFactoryInterface $scopeIds,
        private readonly ConfigFieldPathInterface $fieldPath
    ) {
    }

    /**
     * @inheritDoc
     */
    public function plan(string $wizardId, array $changes): array
    {
        $reach = $this->wizardReach($wizardId);
        $parsed = $this->parseAll($changes);
        $settings = [];
        $paths = [];
        foreach ($parsed as $change) {
            $key = $change['key'];
            $settings[$key] ??= $this->setting($wizardId, $key, $reach);
            foreach (array_keys($settings[$key]['reaches']) as $path) {
                $paths[$path] = $path;
            }
        }
        $values = $this->valuesReader->read(array_values($paths), $reach);

        $planned = [];
        foreach ($parsed as $change) {
            $planned[] = $this->prepare($wizardId, $change, $settings[$change['key']], $reach, $values);
        }

        return ['changes' => $planned, 'scopes' => $this->savingOrder($planned, $values)];
    }

    /**
     * Find the wizard's reach, refusing a wizard nobody declared or the user may not open
     *
     * @param string $wizardId
     * @return ScopeType
     * @throws InvalidWizardRequestException
     */
    private function wizardReach(string $wizardId): ScopeType
    {
        try {
            if (!$this->wizardAccess->isAllowed($wizardId)) {
                throw new InvalidWizardRequestException(
                    InvalidWizardRequestException::REASON_NOT_ALLOWED,
                    sprintf('The signed-in user may not open the wizard "%s".', $wizardId)
                );
            }

            return $this->definitions->get($wizardId)->getReach();
        } catch (UnknownWizardException $unknown) {
            throw new InvalidWizardRequestException(
                InvalidWizardRequestException::REASON_UNKNOWN_WIZARD,
                $unknown->getMessage(),
                $unknown
            );
        }
    }

    /**
     * Read every change of the request
     *
     * @param array<mixed> $changes
     * @return list<Change> In request order
     * @throws InvalidWizardRequestException When a change is not of the expected shape, or one setting is changed
     *     twice at one scope
     */
    private function parseAll(array $changes): array
    {
        $parsed = [];
        $seen = [];
        foreach ($changes as $change) {
            $change = $this->parse($change);
            $id = $change['scope'] . "\n" . $change['key'];
            if (isset($seen[$id])) {
                throw new InvalidWizardRequestException(
                    InvalidWizardRequestException::REASON_DUPLICATE_CHANGE,
                    sprintf('The setting "%s" is changed twice at the scope %s.', $change['key'], $change['scope'])
                );
            }
            $seen[$id] = true;
            $parsed[] = $change;
        }

        return $parsed;
    }

    /**
     * Read one change of the request
     *
     * @param mixed $change
     * @return Change
     * @throws InvalidWizardRequestException When the change is not of the expected shape
     */
    private function parse(mixed $change): array
    {
        if (!is_array($change)) {
            $this->refuseShape('A change is not an object.');
        }
        $scope = $change['scope'] ?? null;
        $key = $change['key'] ?? null;
        $op = self::OPERATIONS[is_string($change['op'] ?? null) ? $change['op'] : ''] ?? null;
        if (!is_string($scope) || !is_string($key) || $op === null) {
            $this->refuseShape('A change needs a scope and a setting key as text, and the operation set or inherit.');
        }
        if ($op === 'set' && !array_key_exists('value', $change)) {
            $this->refuseShape(sprintf('The change of "%s" at the scope %s sets no value.', $key, $scope));
        }

        return ['scope' => $scope, 'key' => $key, 'op' => $op, 'value' => $change['value'] ?? null];
    }

    /**
     * Find a changed setting, its field handler and the reach of each path it is stored under
     *
     * A setting the wizard does not have, or one the user may not change, is refused.
     *
     * @param string $wizardId
     * @param string $key
     * @param ScopeType $wizardReach
     * @return Setting
     * @throws InvalidWizardRequestException
     * @throws InvalidDeclarationException
     */
    private function setting(string $wizardId, string $key, ScopeType $wizardReach): array
    {
        try {
            $descriptor = $this->descriptors->get($wizardId, $key);
        } catch (UnknownSettingException $unknown) {
            throw new InvalidWizardRequestException(
                InvalidWizardRequestException::REASON_UNKNOWN_SETTING,
                $unknown->getMessage(),
                $unknown
            );
        }
        try {
            $handler = $this->fields->get($wizardId, $key);
            $reaches = [];
            foreach ($handler->getReaches($descriptor) as $path => $reach) {
                if (!$this->settingAccess->isAllowed($path)) {
                    throw new InvalidWizardRequestException(
                        InvalidWizardRequestException::REASON_NOT_ALLOWED,
                        sprintf(
                            'The signed-in user may not change the setting "%s" of the wizard "%s".',
                            $key,
                            $wizardId
                        )
                    );
                }
                $reaches[$path] = $reach->limitedTo($wizardReach);
            }
        } catch (InvalidDeclarationException $refusal) {
            $this->refuseNamed($wizardId, $key, $refusal);
        }

        return ['descriptor' => $descriptor, 'handler' => $handler, 'reaches' => $reaches];
    }

    /**
     * Check one change against the scope tree and the setting, and work out the fields it posts
     *
     * @param string $wizardId
     * @param Change $change
     * @param Setting $setting
     * @param ScopeType $wizardReach
     * @param ScopedValuesInterface $values
     * @return PlannedChange
     * @throws InvalidWizardRequestException
     * @throws InvalidDeclarationException
     */
    private function prepare(
        string $wizardId,
        array $change,
        array $setting,
        ScopeType $wizardReach,
        ScopedValuesInterface $values
    ): array {
        $target = $this->target($change, $setting, $wizardReach, $values);
        $postings = [
            'set' => fn (): array => $this->setFields($wizardId, $change, $setting, $target, $values),
            'inherit' => fn (): array => $this->inheritFields($change, $setting, $target),
        ];
        $fields = [];
        foreach ($postings[$change['op']]() as $path => $field) {
            $fields[] = ['path' => $this->fieldPath->locate($path), 'field' => $field];
        }

        return [
            'scope' => $change['scope'],
            'key' => $change['key'],
            'target' => $target,
            'locked' => isset($values->getLocks($setting['reaches'])[$change['scope']]),
            'fields' => $fields,
        ];
    }

    /**
     * Read the change's scope, refusing one that is not a scope of the tree within both reaches
     *
     * @param Change $change
     * @param Setting $setting
     * @param ScopeType $wizardReach
     * @param ScopedValuesInterface $values
     * @return ScopeIdInterface
     * @throws InvalidWizardRequestException
     */
    private function target(
        array $change,
        array $setting,
        ScopeType $wizardReach,
        ScopedValuesInterface $values
    ): ScopeIdInterface {
        $scopeId = $change['scope'];
        try {
            $target = $this->scopeIds->create($scopeId);
        } catch (InvalidScopeIdException $invalid) {
            throw new InvalidWizardRequestException(
                InvalidWizardRequestException::REASON_UNKNOWN_SCOPE,
                $invalid->getMessage(),
                $invalid
            );
        }
        if (!$wizardReach->reaches($target->getType())) {
            $this->refuseReach($change);
        }
        if ($values->getType($scopeId) === null) {
            throw new InvalidWizardRequestException(
                InvalidWizardRequestException::REASON_UNKNOWN_SCOPE,
                sprintf('The scope %s does not exist.', $scopeId)
            );
        }
        foreach ($setting['reaches'] as $reach) {
            if (!$values->reaches($scopeId, $reach)) {
                $this->refuseReach($change);
            }
        }

        return $target;
    }

    /**
     * Work out the fields a change that sets a value posts: each path's value as the setting's field handler gives it
     *
     * @param string $wizardId
     * @param Change $change
     * @param Setting $setting
     * @param ScopeIdInterface $target
     * @param ScopedValuesInterface $values
     * @return array<string, array<string, mixed>> Keyed by config path
     * @throws InvalidWizardRequestException When the value is not one the setting takes
     * @throws InvalidDeclarationException When the handler gives a value for a path the setting is not stored under
     */
    private function setFields(
        string $wizardId,
        array $change,
        array $setting,
        ScopeIdInterface $target,
        ScopedValuesInterface $values
    ): array {
        try {
            $fieldValues = $setting['handler']->toFieldValues(
                $setting['descriptor'],
                $change['value'],
                $target,
                $values
            );
        } catch (InvalidSettingValueException $refused) {
            throw new InvalidWizardRequestException(
                InvalidWizardRequestException::REASON_INVALID_VALUE,
                $refused->getMessage(),
                $refused
            );
        } catch (InvalidDeclarationException $refusal) {
            $this->refuseNamed($wizardId, $change['key'], $refusal);
        }
        $posted = [];
        foreach ($fieldValues as $path => $value) {
            if (!isset($setting['reaches'][$path])) {
                throw new InvalidDeclarationException(
                    InvalidDeclarationException::REASON_FIELD_VALUES,
                    sprintf(
                        'The field handler of the setting "%s" of the wizard "%s" gave a value for %s, a path the '
                        . 'setting is not stored under.',
                        $change['key'],
                        $wizardId,
                        $path
                    )
                );
            }
            $posted[$path] = ['value' => $value];
        }

        return $posted;
    }

    /**
     * Work out the fields a change that inherits posts: every path the setting is stored under, inherited
     *
     * @param Change $change
     * @param Setting $setting
     * @param ScopeIdInterface $target
     * @return array<string, array<string, mixed>> Keyed by config path
     * @throws InvalidWizardRequestException When the scope is the default scope, which has nothing to inherit from
     */
    private function inheritFields(array $change, array $setting, ScopeIdInterface $target): array
    {
        if ($target->getType() === ScopeType::Default) {
            throw new InvalidWizardRequestException(
                InvalidWizardRequestException::REASON_INHERIT_AT_DEFAULT,
                sprintf('The default scope has nothing to inherit "%s" from.', $change['key'])
            );
        }

        return array_fill_keys(array_keys($setting['reaches']), ['inherit' => 1]);
    }

    /**
     * Order the scopes the changes are made at
     *
     * The default scope comes first, then websites, then store views, each level in scope tree order.
     *
     * @param list<PlannedChange> $planned
     * @param ScopedValuesInterface $values
     * @return list<string>
     */
    private function savingOrder(array $planned, ScopedValuesInterface $values): array
    {
        $used = array_flip(array_column($planned, 'scope'));
        $ranked = [];
        foreach ($values->getScopes() as $position => $scope) {
            if (isset($used[$scope['id']])) {
                $ranked[$scope['id']] = [self::SAVING_ORDER[$scope['type']], $position];
            }
        }
        uasort($ranked, static fn (array $one, array $other): int => $one <=> $other);

        return array_map('strval', array_keys($ranked));
    }

    /**
     * Refuse a change at a scope outside the wizard's or the setting's reach
     *
     * @param Change $change
     * @return never
     * @throws InvalidWizardRequestException
     */
    private function refuseReach(array $change): never
    {
        throw new InvalidWizardRequestException(
            InvalidWizardRequestException::REASON_OUT_OF_REACH,
            sprintf('The setting "%s" cannot be set at the scope %s.', $change['key'], $change['scope'])
        );
    }

    /**
     * Refuse a change that is not of the expected shape
     *
     * @param string $problem
     * @return never
     * @throws InvalidWizardRequestException
     */
    private function refuseShape(string $problem): never
    {
        throw new InvalidWizardRequestException(InvalidWizardRequestException::REASON_CHANGE, $problem);
    }

    /**
     * Refuse a declaration fault found while a change was planned, naming the wizard and the setting
     *
     * @param string $wizardId
     * @param string $key
     * @param InvalidDeclarationException $refusal
     * @return never
     * @throws InvalidDeclarationException
     */
    private function refuseNamed(string $wizardId, string $key, InvalidDeclarationException $refusal): never
    {
        throw new InvalidDeclarationException(
            $refusal->getReason(),
            sprintf('The setting "%s" of the wizard "%s": %s', $key, $wizardId, $refusal->getMessage()),
            $refusal
        );
    }
}
