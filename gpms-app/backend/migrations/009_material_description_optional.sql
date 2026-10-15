-- Allow material master to be defined without description (user enters manual description on gate pass)
ALTER TABLE materials ALTER COLUMN description DROP NOT NULL;
