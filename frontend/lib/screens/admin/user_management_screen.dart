import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../core/constants/app_constants.dart';
import '../../data/services/api_service.dart';

final _usersProvider = FutureProvider.family<List<dynamic>, Map<String, String>>((ref, params) async {
  final response = await ApiService().get('/users', queryParameters: {'role': params['role'], 'search': params['search']});
  return response.data['data'] as List;
});

class UserManagementScreen extends ConsumerStatefulWidget {
  const UserManagementScreen({super.key});
  @override
  ConsumerState<UserManagementScreen> createState() => _UserManagementScreenState();
}

class _UserManagementScreenState extends ConsumerState<UserManagementScreen> {
  String _selectedRole = '';
  final _searchCtrl = TextEditingController();
  String _search = '';

  @override
  Widget build(BuildContext context) {
    final params = {'role': _selectedRole, 'search': _search};
    final usersAsync = ref.watch(_usersProvider(params));

    return Scaffold(
      appBar: AppBar(
        title: const Text('User Management'),
        leading: IconButton(icon: const Icon(Icons.arrow_back_rounded), onPressed: () => context.pop()),
        actions: [
          IconButton(
            icon: const Icon(Icons.person_add_rounded),
            onPressed: () => _showAddUserDialog(context),
            tooltip: 'Add User',
          ),
        ],
      ),
      body: Column(
        children: [
          // ─── Search & Filter ───────────────────────────────────────────
          Padding(
            padding: const EdgeInsets.all(AppDimens.paddingMd),
            child: Column(children: [
              TextField(
                controller: _searchCtrl,
                decoration: InputDecoration(
                  hintText: 'Search users by name or email...',
                  prefixIcon: const Icon(Icons.search_rounded),
                  suffixIcon: _search.isNotEmpty ? IconButton(icon: const Icon(Icons.close_rounded), onPressed: () { _searchCtrl.clear(); setState(() => _search = ''); }) : null,
                ),
                onChanged: (v) => setState(() => _search = v),
              ),
              const SizedBox(height: 12),
              Row(children: ['', 'student', 'teacher', 'admin'].map((role) => Padding(
                padding: const EdgeInsets.only(right: 8),
                child: GestureDetector(
                  onTap: () => setState(() => _selectedRole = role),
                  child: Container(
                    padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                    decoration: BoxDecoration(
                      color: _selectedRole == role ? AppColors.primary : Colors.white,
                      borderRadius: BorderRadius.circular(AppDimens.radiusFull),
                      border: Border.all(color: _selectedRole == role ? AppColors.primary : AppColors.divider),
                    ),
                    child: Text(role.isEmpty ? 'All' : role[0].toUpperCase() + role.substring(1), style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: _selectedRole == role ? Colors.white : AppColors.textSecondary, fontFamily: 'Inter')),
                  ),
                ),
              )).toList()),
            ]),
          ),
          // ─── User List ─────────────────────────────────────────────────
          Expanded(
            child: usersAsync.when(
              loading: () => const Center(child: CircularProgressIndicator()),
              error: (e, _) => Center(child: Text('Error: $e')),
              data: (users) => users.isEmpty
                  ? const Center(child: Text('No users found', style: TextStyle(color: AppColors.textHint, fontFamily: 'Inter')))
                  : ListView.builder(
                      padding: const EdgeInsets.only(bottom: 16),
                      itemCount: users.length,
                      itemBuilder: (context, i) {
                        final user = users[i];
                        return ListTile(
                          leading: CircleAvatar(
                            backgroundImage: NetworkImage('https://ui-avatars.com/api/?name=${Uri.encodeComponent(user['name'] ?? '')}&background=1565C0&color=fff&size=64'),
                            radius: 22,
                          ),
                          title: Text(user['name'] ?? '', style: const TextStyle(fontWeight: FontWeight.w600, fontFamily: 'Inter', fontSize: 14)),
                          subtitle: Text(user['email'] ?? '', style: const TextStyle(fontFamily: 'Inter', fontSize: 12, color: AppColors.textHint)),
                          trailing: Row(mainAxisSize: MainAxisSize.min, children: [
                            _RoleChip(role: user['role'] ?? ''),
                            const SizedBox(width: 8),
                            const Icon(Icons.more_vert_rounded, color: AppColors.textHint),
                          ]),
                        );
                      },
                    ),
            ),
          ),
        ],
      ),
    );
  }

  void _showAddUserDialog(BuildContext context) {
    final nameCtrl = TextEditingController();
    final emailCtrl = TextEditingController();
    final passCtrl = TextEditingController();
    String role = 'student';

    showDialog(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setS) => AlertDialog(
          title: const Text('Add New User', style: TextStyle(fontFamily: 'Inter', fontWeight: FontWeight.w600)),
          content: SingleChildScrollView(
            child: Column(mainAxisSize: MainAxisSize.min, children: [
              TextField(controller: nameCtrl, decoration: const InputDecoration(labelText: 'Full Name')),
              const SizedBox(height: 12),
              TextField(controller: emailCtrl, decoration: const InputDecoration(labelText: 'Email')),
              const SizedBox(height: 12),
              TextField(controller: passCtrl, obscureText: true, decoration: const InputDecoration(labelText: 'Password')),
              const SizedBox(height: 12),
              DropdownButtonFormField<String>(
                value: role,
                decoration: const InputDecoration(labelText: 'Role'),
                items: ['student', 'teacher', 'admin'].map((r) => DropdownMenuItem(value: r, child: Text(r))).toList(),
                onChanged: (v) => setS(() => role = v!),
              ),
            ]),
          ),
          actions: [
            TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('Cancel')),
            ElevatedButton(
              onPressed: () async {
                try {
                  await ApiService().post('/users', data: {'name': nameCtrl.text, 'email': emailCtrl.text, 'password': passCtrl.text, 'role': role});
                  ref.invalidate(_usersProvider);
                  if (ctx.mounted) Navigator.pop(ctx);
                  if (mounted) ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('User created!'), backgroundColor: AppColors.success));
                } catch (e) {
                  if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('Error: $e'), backgroundColor: AppColors.error));
                }
              },
              child: const Text('Create'),
            ),
          ],
        ),
      ),
    );
  }
}

class _RoleChip extends StatelessWidget {
  final String role;
  const _RoleChip({required this.role});
  @override
  Widget build(BuildContext context) {
    final color = role == 'admin' ? const Color(0xFF7B1FA2) : role == 'teacher' ? const Color(0xFF00897B) : AppColors.primary;
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
      decoration: BoxDecoration(color: color.withOpacity(0.1), borderRadius: BorderRadius.circular(AppDimens.radiusFull)),
      child: Text(role, style: TextStyle(fontSize: 10, fontWeight: FontWeight.w700, color: color, fontFamily: 'Inter')),
    );
  }
}
