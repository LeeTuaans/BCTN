const { withAndroidManifest } = require('@expo/config-plugins');
const fs = require('fs');
const path = require('path');

const NETWORK_SECURITY_CONFIG_XML = `<?xml version="1.0" encoding="utf-8"?>
<network-security-config>
    <base-config cleartextTrafficPermitted="false">
        <trust-anchors>
            <certificates src="system" />
            <certificates src="user" />
        </trust-anchors>
    </base-config>
    <domain-config>
        <domain includeSubdomains="true">gnizagjzwsrtvaksomkt.supabase.co</domain>
        <domain includeSubdomains="true">supabase.co</domain>
        <trust-anchors>
            <certificates src="system" />
            <certificates src="user" />
        </trust-anchors>
    </domain-config>
</network-security-config>`;

module.exports = function withNetworkSecurityConfig(config) {
  return withAndroidManifest(config, async (config) => {
    console.log('🔧 [Network Security Plugin] Starting...');
    
    const androidManifest = config.modResults;
    const application = androidManifest.manifest.application[0];

    // Add networkSecurityConfig attribute
    application.$['android:networkSecurityConfig'] = '@xml/network_security_config';
    console.log('✅ [Network Security Plugin] AndroidManifest updated');

    // Write network_security_config.xml to res/xml
    const targetDir = path.join(
      config.modRequest.platformProjectRoot,
      'app/src/main/res/xml'
    );
    const targetFile = path.join(targetDir, 'network_security_config.xml');

    // Create directory if not exists
    if (!fs.existsSync(targetDir)) {
      fs.mkdirSync(targetDir, { recursive: true });
      console.log('✅ [Network Security Plugin] Created res/xml directory');
    }

    // Write file directly (not copy)
    fs.writeFileSync(targetFile, NETWORK_SECURITY_CONFIG_XML, 'utf8');
    console.log(`✅ [Network Security Plugin] Written to ${targetFile}`);

    return config;
  });
};
