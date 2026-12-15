ALTER TABLE `publish_metrics` ADD `clicks` integer NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE `publish_metrics` ADD `refunds` integer NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE `publish_metrics` ADD `gross_revenue` real NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE `publish_metrics` ADD `refund_amount` real NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE `publish_metrics` ADD `commission_amount` real NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE `publish_metrics` ADD `currency` text NOT NULL DEFAULT 'CNY';
