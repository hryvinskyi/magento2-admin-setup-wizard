<?php
/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

declare(strict_types=1);

namespace Hryvinskyi\AdminSetupWizard\Test\Unit\Fake;

use Hryvinskyi\AdminSetupWizard\Api\Data\ScopeType;
use Hryvinskyi\AdminSetupWizard\Api\Exception\InvalidDeclarationException;
use Hryvinskyi\AdminSetupWizard\Api\SettingPresentationInterface;

/**
 * Presents the fields given for their paths, and refuses any other path as one without a field
 *
 * @phpstan-import-type Presentation from SettingPresentationInterface
 */
class PresentationFake implements SettingPresentationInterface
{
    /**
     * @param array<string, Presentation> $fields Keyed by config path
     */
    public function __construct(
        private readonly array $fields = []
    ) {
    }

    /**
     * Present one field, labelled and reaching as given, with option values labelled after themselves
     *
     * @param string $label
     * @param ScopeType $reach
     * @param list<string> $options
     * @return Presentation
     */
    public static function field(string $label, ScopeType $reach = ScopeType::Store, array $options = []): array
    {
        return [
            'label' => $label,
            'options' => array_map(
                static fn (string $value): array => ['value' => $value, 'label' => ucfirst($value)],
                $options
            ),
            'reach' => $reach,
        ];
    }

    /**
     * @inheritDoc
     */
    public function present(string $configPath): array
    {
        return $this->fields[$configPath] ?? throw new InvalidDeclarationException(
            InvalidDeclarationException::REASON_FIELD,
            sprintf('The configuration page has no field stored under %s.', $configPath)
        );
    }
}
