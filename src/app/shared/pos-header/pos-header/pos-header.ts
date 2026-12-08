import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Router, RouterLink, RouterLinkActive } from '@angular/router';
import { AuthStore } from '../../../core/auth/auth-store';
import { BrandMark } from '../../brand-mark/brand-mark/brand-mark';

@Component({
  selector: 'app-pos-header',
  imports: [BrandMark, RouterLink, RouterLinkActive],
  templateUrl: './pos-header.html',
  styleUrl: './pos-header.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PosHeader {
  private readonly router = inject(Router);
  protected readonly auth = inject(AuthStore);

  protected async signOut(): Promise<void> {
    await this.auth.signOut();
    await this.router.navigateByUrl('/login');
  }
}
