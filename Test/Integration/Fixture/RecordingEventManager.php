<?php
/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

declare(strict_types=1);

namespace Hryvinskyi\AdminSetupWizard\Test\Integration\Fixture;

use Magento\Framework\Event\ManagerInterface;

/**
 * Notes the name of every event dispatched through it, then dispatches it as the real event manager does
 */
class RecordingEventManager implements ManagerInterface
{
    /**
     * @var list<string>
     */
    public array $names = [];

    /**
     * @param ManagerInterface $inner The real event manager
     */
    public function __construct(
        private readonly ManagerInterface $inner
    ) {
    }

    /**
     * Note the event's name, then dispatch it
     *
     * @param string $eventName
     * @param array<mixed> $data
     * @return void
     */
    public function dispatch($eventName, array $data = [])
    {
        $this->names[] = (string) $eventName;
        $this->inner->dispatch($eventName, $data);
    }
}
