<?php
/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

declare(strict_types=1);

namespace Hryvinskyi\AdminSetupWizard\Model\Wizard;

use Hryvinskyi\AdminSetupWizard\Api\Data\ScopeType;
use Hryvinskyi\AdminSetupWizard\Api\Data\WizardDefinitionInterface;
use Hryvinskyi\AdminSetupWizard\Api\Exception\InvalidDeclarationException;
use Hryvinskyi\AdminSetupWizard\Api\Exception\UnknownWizardException;
use Hryvinskyi\AdminSetupWizard\Api\WizardDefinitionFactoryInterface;
use Hryvinskyi\AdminSetupWizard\Api\WizardDefinitionsInterface;

/**
 * The wizards other modules add to the `definitions` argument in their global `etc/di.xml`, as pure data
 *
 * Item name: the wizard id. Item: an array with `title`, `acl_resource`, `menu_id`, `config_section` and
 * `close_route` (strings, required; the close route may carry parameters as name and value pairs after its action),
 * `breadcrumbs` (an array of strings, none by default), `icon` (a string, none by
 * default) and `reach` (`default`, `website` or `store`; `store` by default). A key the definition does not know is
 * refused, so a typo is never silently ignored.
 *
 * A declaration is read and checked the first time its wizard is asked for, and kept for the rest of the request; a
 * wrong one fails only its own wizard, with an InvalidDeclarationException naming it.
 */
class WizardDefinitions implements WizardDefinitionsInterface
{
    private const KNOWN_KEYS = [
        'title',
        'breadcrumbs',
        'icon',
        'acl_resource',
        'menu_id',
        'config_section',
        'close_route',
        'reach',
    ];

    /**
     * @var array<string, WizardDefinitionInterface>
     */
    private array $built = [];

    /**
     * @param WizardDefinitionFactoryInterface $definitionFactory
     * @param array<mixed> $definitions Each wizard's declaration, keyed by wizard id
     */
    public function __construct(
        private readonly WizardDefinitionFactoryInterface $definitionFactory,
        private readonly array $definitions = []
    ) {
    }

    /**
     * @inheritDoc
     */
    public function get(string $wizardId): WizardDefinitionInterface
    {
        if (!array_key_exists($wizardId, $this->definitions)) {
            throw new UnknownWizardException($wizardId);
        }

        return $this->built[$wizardId] ??= $this->definition($wizardId, $this->definitions[$wizardId]);
    }

    /**
     * @inheritDoc
     */
    public function has(string $wizardId): bool
    {
        return array_key_exists($wizardId, $this->definitions);
    }

    /**
     * Build one wizard from its declaration
     *
     * @param string $wizardId
     * @param mixed $declaration
     * @return WizardDefinitionInterface
     * @throws InvalidDeclarationException
     */
    private function definition(string $wizardId, mixed $declaration): WizardDefinitionInterface
    {
        if (!is_array($declaration)) {
            $this->refuse($wizardId, 'is declared as something other than an array');
        }
        $unknown = array_diff(array_map('strval', array_keys($declaration)), self::KNOWN_KEYS);
        if ($unknown !== []) {
            $this->refuse($wizardId, sprintf('declares unknown keys: %s', implode(', ', $unknown)));
        }

        return $this->definitionFactory->create(
            $wizardId,
            $this->text($wizardId, $declaration, 'title', null),
            $this->breadcrumbs($wizardId, $declaration['breadcrumbs'] ?? []),
            $this->text($wizardId, $declaration, 'icon', ''),
            $this->text($wizardId, $declaration, 'acl_resource', null),
            $this->text($wizardId, $declaration, 'menu_id', null),
            $this->text($wizardId, $declaration, 'config_section', null),
            $this->text($wizardId, $declaration, 'close_route', null),
            $this->reach($wizardId, $this->text($wizardId, $declaration, 'reach', ScopeType::Store->value))
        );
    }

    /**
     * Read a text value of a declaration; required when it has no default
     *
     * @param string $wizardId
     * @param array<mixed> $declaration
     * @param string $key
     * @param string|null $default
     * @return string
     * @throws InvalidDeclarationException When the value is absent without a default, or is not text
     */
    private function text(string $wizardId, array $declaration, string $key, ?string $default): string
    {
        $value = $declaration[$key] ?? $default;
        if (!is_string($value)) {
            $this->refuse($wizardId, sprintf('needs "%s" as text', $key));
        }

        return $value;
    }

    /**
     * Read the breadcrumbs: an array of texts, in the order declared, whatever their item names
     *
     * @param string $wizardId
     * @param mixed $breadcrumbs
     * @return list<string>
     * @throws InvalidDeclarationException When the breadcrumbs are not an array of texts
     */
    private function breadcrumbs(string $wizardId, mixed $breadcrumbs): array
    {
        if (!is_array($breadcrumbs)) {
            $this->refuse($wizardId, 'needs "breadcrumbs" as an array of texts');
        }
        $trail = [];
        foreach ($breadcrumbs as $breadcrumb) {
            if (!is_string($breadcrumb)) {
                $this->refuse($wizardId, 'needs "breadcrumbs" as an array of texts');
            }
            $trail[] = $breadcrumb;
        }

        return $trail;
    }

    /**
     * Read the reach
     *
     * @param string $wizardId
     * @param string $reach
     * @return ScopeType
     * @throws InvalidDeclarationException When the text is not a scope level
     */
    private function reach(string $wizardId, string $reach): ScopeType
    {
        return ScopeType::tryFrom($reach) ?? throw new InvalidDeclarationException(
            InvalidDeclarationException::REASON_REACH,
            sprintf('The wizard "%s" needs "reach" as default, website or store, not "%s".', $wizardId, $reach)
        );
    }

    /**
     * Refuse a declaration that cannot be read
     *
     * @param string $wizardId
     * @param string $problem
     * @return never
     * @throws InvalidDeclarationException
     */
    private function refuse(string $wizardId, string $problem): never
    {
        throw new InvalidDeclarationException(
            InvalidDeclarationException::REASON_DECLARATION,
            sprintf('The wizard "%s" %s.', $wizardId, $problem)
        );
    }
}
