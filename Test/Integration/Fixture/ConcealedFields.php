<?php
/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

declare(strict_types=1);

namespace Hryvinskyi\AdminSetupWizard\Test\Integration\Fixture;

use Magento\Config\Model\Config\Structure\ElementVisibilityInterface;

/**
 * A configuration page visibility rule that disables the fields at the places given and leaves everything else as the
 * real rule decides
 */
class ConcealedFields implements ElementVisibilityInterface
{
    /**
     * @param ElementVisibilityInterface $inner The real rule
     * @param list<string> $disabled Places on the configuration page, as `section/group/field`
     */
    public function __construct(
        private readonly ElementVisibilityInterface $inner,
        private readonly array $disabled
    ) {
    }

    /**
     * @inheritDoc
     */
    public function isDisabled($path)
    {
        return in_array($path, $this->disabled, true) || $this->inner->isDisabled($path);
    }

    /**
     * @inheritDoc
     */
    public function isHidden($path)
    {
        return $this->inner->isHidden($path);
    }
}
