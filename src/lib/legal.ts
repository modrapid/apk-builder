/**
 * Text shown in the menu: Privacy Policy, Terms of Use and About.
 * Edit this file to change the wording (it is plain text; a blank line starts a new paragraph).
 */
export const APP_NAME = 'Zappeg';
export const APP_TAGLINE = 'Turn any link or code into an Android app';
export const APP_VERSION = '1.0';

export interface LegalDoc {
  title: string;
  updated?: string;
  sections: { heading: string; body: string }[];
}

export const PRIVACY: LegalDoc = {
  title: 'Privacy Policy',
  updated: 'Last updated: December 2026',
  sections: [
    {
      heading: 'What stays on your device',
      body: 'Your projects (settings, files, icons) are saved in this browser on your device. Zappeg does not create an account for you. Clearing your browser data removes your projects, so export a backup from the Files tab when a project matters.',
    },
    {
      heading: 'What is sent when you build',
      body: 'When you press Build, the project settings, the website link, your code files and your icon are sent to the Zappeg server and then to the build service that compiles the APK. They are used only to create your app and its download. Do not put secrets (passwords, private keys) inside your code or custom scripts.',
    },
    {
      heading: 'Apps you create',
      body: 'Apps built with Zappeg are yours. If you add AdMob or other advertising, those services may collect device and usage data inside your app. You are responsible for telling your own users about this in your app\'s privacy policy and for following the rules of the ad networks and app stores you use.',
    },
    {
      heading: 'Cookies and tracking',
      body: 'Zappeg stores only what it needs to work (your projects, theme choice and access password) in your browser storage. It does not use advertising cookies.',
    },
    {
      heading: 'Contact',
      body: 'For questions about this policy or to ask for removal of build data, contact the owner of this Zappeg installation.',
    },
  ],
};

export const TERMS: LegalDoc = {
  title: 'Terms of Use',
  updated: 'Last updated: December 2026',
  sections: [
    {
      heading: 'Using Zappeg',
      body: 'Zappeg helps you package a website or your own code as an Android app. Use it only for websites and content you own or have permission to use.',
    },
    {
      heading: 'Your responsibility',
      body: 'You are responsible for your app, its content, its ads and for following the policies of Google Play, AdMob and any other service you use. Do not build apps that are illegal, misleading, harmful or that infringe the rights of others.',
    },
    {
      heading: 'No guarantee',
      body: 'The service is provided as is. Builds can fail, and an app store may reject an app made from a website. Keep your own backups of your projects and signing keys.',
    },
  ],
};

export const ABOUT: LegalDoc = {
  title: 'About Zappeg',
  sections: [
    {
      heading: APP_TAGLINE,
      body: 'Build an Android app from a website link, from your own HTML / CSS / JS code, or from a link plus your own code that is added on top of the website.\n\nSet the name, icon, splash screen, permissions and ads, press Build, and download the APK.',
    },
  ],
};
