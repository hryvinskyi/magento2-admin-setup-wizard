<?php
/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

declare(strict_types=1);

namespace Hryvinskyi\AdminSetupWizard\Model\Setting;

use Hryvinskyi\AdminSetupWizard\Api\Data\ScopedValuesInterface;
use Hryvinskyi\AdminSetupWizard\Api\Data\ScopeType;
use Hryvinskyi\AdminSetupWizard\Api\Data\SettingDescriptorInterface;
use Hryvinskyi\AdminSetupWizard\Api\DraftItemProviderInterface;
use Hryvinskyi\AdminSetupWizard\Api\DraftItemsInterface;
use Hryvinskyi\AdminSetupWizard\Api\Exception\InvalidDeclarationException;
use Hryvinskyi\AdminSetupWizard\Api\PatternTranslatorInterface;
use Hryvinskyi\AdminSetupWizard\Api\ScopedValuesReaderInterface;
use Hryvinskyi\AdminSetupWizard\Api\SettingAccessInterface;
use Hryvinskyi\AdminSetupWizard\Api\SettingDescriptorsInterface;
use Hryvinskyi\AdminSetupWizard\Api\SettingFieldsPoolInterface;
use Hryvinskyi\AdminSetupWizard\Api\SettingKindsInterface;
use Hryvinskyi\AdminSetupWizard\Api\SettingPresentationInterface;
use Hryvinskyi\AdminSetupWizard\Api\WizardDefinitionsInterface;
use Hryvinskyi\AdminSetupWizard\Api\WizardStateInterface;
use Psr\Log\LoggerInterface;

/**
 * Assembles a wizard's state from its definition, its settings and what is stored, shipped and fixed for each, read
 * in one pass over every path of every setting the user may open
 *
 * The wizard's reach narrows the scope tree before anything is read, and every setting's reach to the narrower of its
 * field's and the wizard's. A setting stored under any path the signed-in user may not change is left out altogether,
 * as if it were not declared — the saver refuses a change of it on the same rule. A setting's locks cover every path
 * its field handler stores it under.
 *
 * A draft item's slice is asked of its provider only for a user its access rule allows. A provider that throws, or
 * gives a slice JSON cannot carry, is logged with the wizard and the item and left out: one plug-in's failure never
 * keeps the wizard from opening.
 *
 * @phpstan-import-type Setting from WizardStateInterface
 * @phpstan-import-type Items from WizardStateInterface
 * @phpstan-import-type Presentation from SettingPresentationInterface
 * @phpstan-type Plan array{
 *     descriptor: SettingDescriptorInterface,
 *     presentation: Presentation,
 *     reach: ScopeType,
 *     reaches: array<string, ScopeType>
 * }
 */
class WizardState implements WizardStateInterface
{
    /**
     * @param WizardDefinitionsInterface $definitions
     * @param SettingDescriptorsInterface $descriptors
     * @param SettingFieldsPoolInterface $fields
     * @param SettingKindsInterface $kinds
     * @param SettingPresentationInterface $presentation
     * @param SettingAccessInterface $access
     * @param PatternTranslatorInterface $patternTranslator
     * @param ScopedValuesReaderInterface $valuesReader
     * @param DraftItemsInterface $draftItems
     * @param LoggerInterface $logger
     */
    public function __construct(
        private readonly WizardDefinitionsInterface $definitions,
        private readonly SettingDescriptorsInterface $descriptors,
        private readonly SettingFieldsPoolInterface $fields,
        private readonly SettingKindsInterface $kinds,
        private readonly SettingPresentationInterface $presentation,
        private readonly SettingAccessInterface $access,
        private readonly PatternTranslatorInterface $patternTranslator,
        private readonly ScopedValuesReaderInterface $valuesReader,
        private readonly DraftItemsInterface $draftItems,
        private readonly LoggerInterface $logger
    ) {
    }

    /**
     * @inheritDoc
     */
    public function forWizard(string $wizardId): array
    {
        $wizardReach = $this->definitions->get($wizardId)->getReach();
        $plans = [];
        $paths = [];
        foreach ($this->descriptors->forWizard($wizardId) as $descriptor) {
            $plan = $this->plan($wizardId, $descriptor, $wizardReach);
            if ($plan === null) {
                continue;
            }
            $plans[] = $plan;
            foreach (array_keys($plan['reaches']) as $path) {
                $paths[$path] = $path;
            }
        }
        $values = $this->valuesReader->read(array_values($paths), $wizardReach);

        $settings = [];
        foreach ($plans as $plan) {
            $settings[] = $this->setting($plan, $values);
        }

        return [
            'scopes' => $values->getScopes(),
            'settings' => $settings,
            'items' => $this->items($wizardId),
        ];
    }

    /**
     * Decide whether a setting is reported, and read its field and the paths it is stored under
     *
     * @param string $wizardId
     * @param SettingDescriptorInterface $descriptor
     * @param ScopeType $wizardReach
     * @return Plan|null Null when the signed-in user may not open the section of the setting's field, or of a field
     *     of any other path the setting is stored under
     * @throws InvalidDeclarationException When the setting has no field on the configuration page
     */
    private function plan(string $wizardId, SettingDescriptorInterface $descriptor, ScopeType $wizardReach): ?array
    {
        $handler = $this->fields->get($wizardId, $descriptor->getKey());
        try {
            if (!$this->access->isAllowed($descriptor->getPath())) {
                return null;
            }
            $reaches = [];
            foreach ($handler->getReaches($descriptor) as $path => $reach) {
                if (!$this->access->isAllowed($path)) {
                    return null;
                }
                $reaches[$path] = $reach->limitedTo($wizardReach);
            }
            $presentation = $this->presentation->present($descriptor->getPath());
        } catch (InvalidDeclarationException $refusal) {
            throw new InvalidDeclarationException(
                $refusal->getReason(),
                sprintf(
                    'The setting "%s" of the wizard "%s": %s',
                    $descriptor->getKey(),
                    $wizardId,
                    $refusal->getMessage()
                ),
                $refusal
            );
        }

        return [
            'descriptor' => $descriptor,
            'presentation' => $presentation,
            'reach' => $presentation['reach']->limitedTo($wizardReach),
            'reaches' => $reaches,
        ];
    }

    /**
     * Describe one setting with its values
     *
     * @param Plan $plan
     * @param ScopedValuesInterface $values
     * @return Setting
     */
    private function setting(array $plan, ScopedValuesInterface $values): array
    {
        $descriptor = $plan['descriptor'];
        $path = $descriptor->getPath();
        $reach = $plan['reach'];
        $kind = $this->kinds->get($descriptor->getKind());

        $own = [];
        foreach ($values->getOwn($path, $reach) as $scopeId => $raw) {
            $own[$scopeId] = $kind->present($raw);
        }

        $setting = [
            'key' => $descriptor->getKey(),
            'path' => $path,
            'kind' => $kind->getCode(),
            'step' => $descriptor->getStep(),
            'label' => $plan['presentation']['label'],
            'options' => $plan['presentation']['options'],
            'reach' => $reach->value,
            'builtIn' => $kind->present($values->getBuiltIn($path)),
            'values' => $this->map($own),
            'locks' => $this->map($values->getLocks($plan['reaches'])),
        ];
        $pattern = $descriptor->getPattern();
        if ($pattern !== null) {
            $setting['pattern'] = $this->patternTranslator->toEcmaScript($pattern);
        }
        $min = $descriptor->getMin();
        if ($min !== null) {
            $setting['min'] = $min;
        }
        $max = $descriptor->getMax();
        if ($max !== null) {
            $setting['max'] = $max;
        }
        if ($descriptor->isCaseInsensitive()) {
            $setting['caseInsensitive'] = true;
        }

        return $setting;
    }

    /**
     * Read the slice of each draft item the user may see
     *
     * @param string $wizardId
     * @return Items
     * @throws InvalidDeclarationException When one of the wizard's items is registered wrongly
     */
    private function items(string $wizardId): array|\stdClass
    {
        $items = [];
        foreach ($this->draftItems->allowedForWizard($wizardId) as $itemId => $item) {
            $slice = $this->slice($wizardId, $itemId, $item);
            if ($slice !== null) {
                $items[$itemId] = $this->map($slice);
            }
        }

        return $this->map($items);
    }

    /**
     * Ask a provider for its slice, leaving out one that cannot be given
     *
     * @param string $wizardId
     * @param string $itemId
     * @param DraftItemProviderInterface $item
     * @return array<string, mixed>|null Null when the provider failed or its slice cannot be encoded as JSON
     */
    private function slice(string $wizardId, string $itemId, DraftItemProviderInterface $item): ?array
    {
        try {
            $slice = $item->state();
            json_encode($slice, JSON_THROW_ON_ERROR);
        } catch (\Throwable $failure) {
            $this->logger->error(
                'A wizard draft item gave no state; the wizard opens without it.',
                ['wizard' => $wizardId, 'item' => $itemId, 'exception' => $failure]
            );

            return null;
        }

        return $slice;
    }

    /**
     * Keep a map an object when it is empty, so it encodes as a JSON object rather than an empty list
     *
     * @template T
     * @param array<string,T> $map
     * @return array<string, T>|\stdClass
     */
    private function map(array $map): array|\stdClass
    {
        return $map === [] ? (object) [] : $map;
    }
}
