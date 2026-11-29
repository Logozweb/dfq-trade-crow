<?php
/**
 * DFQ Trade Crow - Local Configuration Override
 * 
 * Instructions for cPanel / Shared Hosting:
 * 1. Copy or rename this file to "config.local.php" inside the "api/" folder.
 * 2. Replace the values below with your actual cPanel MySQL database credentials.
 * 3. This file is git-ignored, meaning your passwords and settings will NEVER be
 *    overwritten when you run "git pull" or cPanel Git Version Control updates!
 */

$DB_HOST = "localhost";
$DB_NAME = "yourcpaneluser_dfqdb";      // e.g. paul_dfqtrade
$DB_USER = "yourcpaneluser_dfquser";     // e.g. paul_dbadmin
$DB_PASS = "YourActualStrongPasswordHere";
$SITE_EMAIL = "notifications@yourdomain.com";
