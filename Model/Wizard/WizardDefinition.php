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

/**
 * A wizard definition, valid by construction; built through WizardDefinitionFactoryInterface by the wizard registry
 *
 * Refused when created: an id outside ID_PATTERN, a blank title or breadcrumb, an icon other than lower-case letters,
 * digits and hyphens, an access rule or a menu item not written `Vendor_Module::name`, a section id other than
 * letters, digits and underscores, a close route other than one to three segments of letters, digits and underscores
 * (three of them followed by any number of name and value pairs, which the admin's URL builder reads as parameters).
 */
class WizardDefinition implements WizardDefinitionInterface
{
    private const RESOURCE_PATTERN = '/^[A-Z][A-Za-z0-9]*_[A-Z][A-Za-z0-9]*::[A-Za-z0-9_]+$/D';
    private const ICON_PATTERN = '/^[a-z0-9-]*$/D';
    private const SECTION_PATTERN = '/^[A-Za-z0-9_]+$/D';
    private const ROUTE_PATTERN = '#^[a-z0-9_]+(?:(?:/[A-Za-z0-9_]+){0,2}'
        . '|(?:/[A-Za-z0-9_]+){2}(?:/[A-Za-z0-9_]+/[A-Za-z0-9_.-]+)+)$#D';

    /**
     * @var list<string>
     */
    private readonly array $breadcrumbs;

    /**
     * @param string $id
     * @param string $title
     * @param array<mixed> $breadcrumbs
     * @param string $icon
     * @param string $aclResource
     * @param string $menuId
     * @param string $configSection
     * @param string $closeRoute
     * @param ScopeType $reach
     * @throws InvalidDeclarationException When a value breaks a rule the definition states
     */
    public function __construct(
        private readonly string $id,
        private readonly string $title,
        array $breadcrumbs,
        private readonly string $icon,
        private readonly string $aclResource,
        private readonly string $menuId,
        private readonly string $configSection,
        private readonly string $closeRoute,
        private readonly ScopeType $reach
    ) {
        if (preg_match(self::ID_PATTERN, $id) !== 1) {
            throw new InvalidDeclarationException(
                InvalidDeclarationException::REASON_WIZARD_ID,
                sprintf('"%s" is not a wizard id: use a lower-case letter, then up to 31 lower-case letters, '
                    . 'digits and underscores.', $id)
            );
        }
        if (trim($title) === '') {
            $this->refuse(InvalidDeclarationException::REASON_TITLE, 'needs a title');
        }
        $this->breadcrumbs = $this->trail($breadcrumbs);
        if (preg_match(self::ICON_PATTERN, $icon) !== 1) {
            $this->refuse(
                InvalidDeclarationException::REASON_ICON,
                'needs an icon name of lower-case letters, digits and hyphens'
            );
        }
        if (preg_match(self::RESOURCE_PATTERN, $aclResource) !== 1) {
            $this->refuse(
                InvalidDeclarationException::REASON_ACL_RESOURCE,
                sprintf('needs an access rule written Vendor_Module::resource, not "%s"', $aclResource)
            );
        }
        if (preg_match(self::RESOURCE_PATTERN, $menuId) !== 1) {
            $this->refuse(
                InvalidDeclarationException::REASON_MENU_ID,
                sprintf('needs a menu item written Vendor_Module::item, not "%s"', $menuId)
            );
        }
        if (preg_match(self::SECTION_PATTERN, $configSection) !== 1) {
            $this->refuse(
                InvalidDeclarationException::REASON_CONFIG_SECTION,
                sprintf('needs a configuration section id of letters, digits and underscores, not "%s"', $configSection)
            );
        }
        if (preg_match(self::ROUTE_PATTERN, $closeRoute) !== 1) {
            $this->refuse(
                InvalidDeclarationException::REASON_CLOSE_ROUTE,
                sprintf(
                    'needs a close route of one to three segments, then name and value pairs, not "%s"',
                    $closeRoute
                )
            );
        }
    }

    /**
     * @inheritDoc
     */
    public function getId(): string
    {
        return $this->id;
    }

    /**
     * @inheritDoc
     */
    public function getTitle(): string
    {
        return $this->title;
    }

    /**
     * @inheritDoc
     */
    public function getBreadcrumbs(): array
    {
        return $this->breadcrumbs;
    }

    /**
     * @inheritDoc
     */
    public function getIcon(): string
    {
        return $this->icon;
    }

    /**
     * @inheritDoc
     */
    public function getAclResource(): string
    {
        return $this->aclResource;
    }

    /**
     * @inheritDoc
     */
    public function getMenuId(): string
    {
        return $this->menuId;
    }

    /**
     * @inheritDoc
     */
    public function getConfigSection(): string
    {
        return $this->configSection;
    }

    /**
     * @inheritDoc
     */
    public function getCloseRoute(): string
    {
        return $this->closeRoute;
    }

    /**
     * @inheritDoc
     */
    public function getReach(): ScopeType
    {
        return $this->reach;
    }

    /**
     * Read the breadcrumbs as a list of phrases that are not blank, in the order given
     *
     * @param array<mixed> $breadcrumbs
     * @return list<string>
     * @throws InvalidDeclarationException When a breadcrumb is not text or is blank
     */
    private function trail(array $breadcrumbs): array
    {
        $trail = [];
        foreach ($breadcrumbs as $breadcrumb) {
            if (!is_string($breadcrumb) || trim($breadcrumb) === '') {
                $this->refuse(InvalidDeclarationException::REASON_BREADCRUMBS, 'has a breadcrumb that is not text');
            }
            $trail[] = $breadcrumb;
        }

        return $trail;
    }

    /**
     * Refuse the definition, naming the wizard
     *
     * @param string $reason
     * @param string $problem
     * @return never
     * @throws InvalidDeclarationException
     */
    private function refuse(string $reason, string $problem): never
    {
        throw new InvalidDeclarationException($reason, sprintf('The wizard "%s" %s.', $this->id, $problem));
    }
}
