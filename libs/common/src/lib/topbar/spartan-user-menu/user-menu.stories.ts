import { moduleMetadata, type Meta } from '@storybook/angular-vite';
import { UserMenuComponent } from './user-menu.component';

interface UserMenuStoryArgs {
  canManageAccount: boolean;
  isRagAccount: boolean;
  workflow: string;
  isKbAdmin: boolean;
}

const meta: Meta<UserMenuStoryArgs> = {
  title: 'Navigation/User menu',
  component: UserMenuComponent,
  tags: ['autodocs'],
  decorators: [
    moduleMetadata({
      imports: [UserMenuComponent],
    }),
  ],
  parameters: {
    layout: 'fullscreen',
    controls: { disable: true },
    docs: {
      description: {
        component: `The UserMenu component provides a dropdown menu for viewing user identity and accessing administration pages. Its contents is different based on user’s context and permissions.`,
      },
    },
  },
  args: {
    canManageAccount: true,
    isRagAccount: true,
    workflow: 'classic',
    isKbAdmin: false,
  },
  render: (args) => ({
    props: args,
    template: `<div class="w-82 p-6">
      <lib-user-menu 
        [account]="{ can_manage_account: canManageAccount, workflow }"
        userName="John Smith"
        email="john.smith@example.com"
        [unreadNotifications]="2"
        [isRagAccount]="isRagAccount"
        [isSubscribedToStripe]="true"
        [isStripeAvailable]="true"
        [isNuaKeyAuthorized]="true"
        [isKbAdmin]="isKbAdmin"
        version="hash8vgd732s"
      ></lib-user-menu>
    </div>`,
  }),
};

export default meta;

export const Default = {};

export const ReaderUser = {
  args: { canManageAccount: false },
  parameters: {
    docs: {
      description: {
        story: 'A reader user cannot access administration pages.',
      },
    },
  },
};

export const WithoutAgenticRAG = {
  args: { isRagAccount: false },
  parameters: {
    docs: {
      description: {
        story:
          'If Agentic RAG capability is disabled, then menu items related to Knowledge Boxes and Retrieval Agents are hidden.',
      },
    },
  },
};

export const ContextBox = {
  args: { workflow: 'cowork', isKbAdmin: true },
  parameters: {
    docs: {
      description: {
        story: 'A tailored set of menu items is displayed for Context Boxes.',
      },
    },
  },
};
