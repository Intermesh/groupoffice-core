import {JmapDataSource} from "../../jmap";
import {BaseEntity} from "@intermesh/goui";
export * from './EmailTemplatePanel';
export * from "./EmailTemplateTable";
export * from "./EmailTemplateDialog";

export interface EmailTemplate extends BaseEntity {
	moduleId: string,
	key: string | null,
	language: string,
	name: string,
	subject: string,
	body: string,
	/** The level of the current user, from the permissions of the template when its module wants them */
	permissionLevel?: number
}

export const emailTemplateDS = new JmapDataSource<EmailTemplate>("EmailTemplate");