<?php
/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

declare(strict_types=1);

namespace Hryvinskyi\AdminSetupWizard\Model\Config;

use Hryvinskyi\AdminSetupWizard\Api\ConfigFieldLookupInterface;
use Hryvinskyi\AdminSetupWizard\Api\Data\ScopeType;
use Hryvinskyi\AdminSetupWizard\Api\Exception\InvalidDeclarationException;
use Hryvinskyi\AdminSetupWizard\Api\SettingPresentationInterface;
use Magento\Config\Model\Config\Structure\Element\Field;

/**
 * Reads a setting's label, options and reach from the configuration page's field stored under the same path
 *
 * A field that stores its value under another path (`config_path`) is found by that path; a path without a field, as
 * the field lookup decides it, is refused. Option groups are flattened into their options.
 *
 * @phpstan-import-type Option from SettingPresentationInterface
 */
class SettingPresentation implements SettingPresentationInterface
{
    /**
     * @param ConfigFieldLookupInterface $fields
     */
    public function __construct(
        private readonly ConfigFieldLookupInterface $fields
    ) {
    }

    /**
     * @inheritDoc
     */
    public function present(string $configPath): array
    {
        $field = $this->fields->find($configPath);
        if ($field === null) {
            throw new InvalidDeclarationException(
                InvalidDeclarationException::REASON_FIELD,
                sprintf('The configuration page has no field stored under %s.', $configPath)
            );
        }

        return [
            'label' => trim((string) $field->getLabel()),
            'options' => $this->options($field->getOptions()),
            'reach' => $this->reach($field),
        ];
    }

    /**
     * Read the narrowest scope the field shows at
     *
     * @param Field $field
     * @return ScopeType
     */
    private function reach(Field $field): ScopeType
    {
        if ($field->showInStore()) {
            return ScopeType::Store;
        }
        if ($field->showInWebsite()) {
            return ScopeType::Website;
        }

        return ScopeType::Default;
    }

    /**
     * Normalise a field's options into a flat list of text values and labels
     *
     * @param mixed $options As the source model gave them: options, or groups of options under `value`
     * @return list<Option>
     */
    private function options(mixed $options): array
    {
        $flat = [];
        foreach (is_array($options) ? $options : [] as $option) {
            if (!is_array($option)) {
                continue;
            }
            $value = $option['value'] ?? null;
            if (is_array($value)) {
                array_push($flat, ...$this->options($value));
                continue;
            }
            $flat[] = [
                'value' => is_scalar($value) ? (string) $value : '',
                'label' => $this->text($option['label'] ?? ''),
            ];
        }

        return $flat;
    }

    /**
     * Read an option label, which a source model may give as a phrase
     *
     * @param mixed $label
     * @return string
     */
    private function text(mixed $label): string
    {
        return is_scalar($label) || $label instanceof \Stringable ? (string) $label : '';
    }
}
