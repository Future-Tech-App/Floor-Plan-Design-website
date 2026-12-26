<?php
declare(strict_types=1);

/**
 * Premium plans shown on /premium. Prices and badges are set in Admin → Pricing
 * (stored in app_settings); purchases happen in the Android/iOS apps.
 */
final class Pricing
{
    /** The plans both apps sell: [name, unit after the price, days (null = forever), how it is billed]. */
    public const PLANS = [
        'day'      => ['1 Day Pass', '24 hours', 1, '24-hour full access'],
        'monthly'  => ['Monthly', 'month', 30, 'Renews every month'],
        'halfyear' => ['6 Months', '6 months', 182, 'Renews every 6 months'],
        'yearly'   => ['Yearly', 'year', 365, 'Renews every year'],
        'lifetime' => ['Lifetime', 'one time', null, 'One-time purchase, never expires'],
    ];
    public const BADGES = ['' => 'None', 'popular' => 'Most popular', 'best' => 'Best value'];

    /** Free vs Premium comparison rows: [feature, free, premium]. true = included. */
    public const FEATURES = [
        ['Floor plan editor, furniture library & 3D view', true, true],
        ['Construction, area & unit calculators', true, true],
        ['Plan templates', true, true],
        ['Saved plans', 'Limited', 'Unlimited'],
        ['Export', 'Basic', 'PNG, PDF, SVG & more'],
        ['AI floor plan generator & analyzer', 'Limited', 'Full access'],
        ['Ads', 'With ads', 'No ads'],
        ['Platforms', 'Android & iOS', 'Android & iOS'],
    ];

    /** Admin values with defaults. */
    public static function settings(): array
    {
        $s = Repository::allSettings();
        $out = ['currency' => $s['price_currency'] ?? '$'];
        foreach (array_keys(self::PLANS) as $k) {
            $out[$k] = [
                'on'    => ($s['price_' . $k . '_on'] ?? '1') === '1',
                'price' => $s['price_' . $k] ?? '',
                'badge' => $s['price_' . $k . '_badge'] ?? ($k === 'yearly' ? 'best' : ($k === 'lifetime' ? 'popular' : '')),
            ];
        }
        return $out;
    }

    /** Plans for the public page, with per-month cost and savings when prices are set. */
    public static function plans(): array
    {
        $s = self::settings();
        $monthly = is_numeric($s['monthly']['price']) ? (float) $s['monthly']['price'] : null;
        $plans = [];
        foreach (self::PLANS as $k => [$label, $per, $days, $billing]) {
            if (!$s[$k]['on']) {
                continue;
            }
            $price = is_numeric($s[$k]['price']) ? (float) $s[$k]['price'] : null;
            $months = ['halfyear' => 6, 'yearly' => 12][$k] ?? null;
            $perMonth = $price !== null && $months ? $price / $months : null;
            $save = $perMonth !== null && $monthly ? (int) round((1 - $perMonth / $monthly) * 100) : null;
            $plans[] = [
                'key' => $k, 'label' => $label, 'per' => $per, 'billing' => $billing, 'price' => $price,
                'priceText' => $price !== null ? $s['currency'] . number_format($price, 2) : null,
                'perMonthText' => $perMonth !== null ? $s['currency'] . number_format($perMonth, 2) . ' / month' : null,
                'save' => $save !== null && $save > 0 ? $save : null,
                'badge' => self::BADGES[$s[$k]['badge']] ?? '', 'badgeKey' => $s[$k]['badge'],
            ];
        }
        return $plans;
    }
}
