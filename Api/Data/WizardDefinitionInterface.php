<?php
/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

declare(strict_types=1);

namespace Hryvinskyi\AdminSetupWizard\Api\Data;

/**
 * One setup wizard an installation offers: who may open it, where it sits in the admin, and which scopes it edits
 *
 * Valid by construction. The title and the breadcrumbs are source phrases, returned as declared: whatever prints them
 * translates them.
 *
 * @api
 */
interface WizardDefinitionInterface
{
    /**
     * What a wizard id is made of: a lower-case letter, then up to 31 lower-case letters, digits and underscores
     */
    public const ID_PATTERN = '/^[a-z][a-z0-9_]{0,31}$/D';

    /**
     * Get the id the wizard is declared under
     *
     * @return string
     */
    public function getId(): string;

    /**
     * Get the title of the wizard's page, as a source phrase
     *
     * @return string Never blank
     */
    public function getTitle(): string;

    /**
     * Get the trail of the page's breadcrumbs, outermost first, as source phrases
     *
     * @return list<string> Never blank items; empty when the page shows no trail
     */
    public function getBreadcrumbs(): array;

    /**
     * Get the name of the icon the page's header shows
     *
     * @return string Lower-case letters, digits and hyphens; empty for no icon
     */
    public function getIcon(): string;

    /**
     * Get the access rule a user needs to open the wizard at all
     *
     * @return string An ACL resource id, as `Vendor_Module::resource`
     */
    public function getAclResource(): string;

    /**
     * Get the admin menu item the page highlights
     *
     * @return string A menu item id, as `Vendor_Module::item`
     */
    public function getMenuId(): string;

    /**
     * Get the Stores › Configuration section the wizard's advanced settings link opens
     *
     * @return string A section id
     */
    public function getConfigSection(): string;

    /**
     * Get the admin route the wizard's close button leads to: the page the wizard is opened from
     *
     * @return string A route path of one to three segments, as `frontname/controller/action`; a path of all three
     *     may go on with parameter pairs, as `adminhtml/system_config/edit/section/<section id>`
     */
    public function getCloseRoute(): string;

    /**
     * Get the narrowest scope the wizard offers
     *
     * `default` offers the default scope alone and shows no scope bar; `website` adds the websites; `store` adds the
     * store views too.
     *
     * @return ScopeType
     */
    public function getReach(): ScopeType;
}
